/* SPDX-License-Identifier: GPL-2.0-or-later */
#include <stdint.h>
#include <emscripten.h>
#include "doomgeneric.h"
#include "d_loop.h"
#include "doomstat.h"
#include "m_menu.h"
#include "g_game.h"

/* Browser-facing adapter for DoomGeneric. The worker drives everything through the badge_* exports. */

/* Ring buffer of key events: low byte is the Doom key code, bit 8 is down. */
static uint16_t keys[512];
static unsigned read_key, write_key;
static uint32_t ticks = 1;
static unsigned step = 1, pressed_at[256];

void DG_Init(void) {}
void DG_DrawFrame(void) {}
void DG_SetWindowTitle(const char *title) { (void)title; }
uint32_t DG_GetTicksMs(void) { return ticks; }
void DG_SleepMs(uint32_t ms) { ticks += ms; }
int DG_GetKey(int *pressed, unsigned char *key) {
    if (read_key == write_key) return 0;
    uint16_t value = keys[read_key % 512];
    unsigned char code = value & 255;
    /* A fast browser tap still needs one simulation tic with the key held. */
    if (!(value >> 8) && pressed_at[code] == step) return 0;
    read_key++;
    *pressed = value >> 8;
    *key = code;
    if (*pressed) pressed_at[code] = step;
    return 1;
}
EMSCRIPTEN_KEEPALIVE void badge_key(int key, int down) {
    if (write_key - read_key < 512)
        keys[write_key++ % 512] = (down << 8) | (key & 255);
}
/* Starts E1M1 at skill 3 with sound off, using the WAD the worker wrote to the virtual filesystem. */
EMSCRIPTEN_KEEPALIVE void badge_start(void) {
    static char *args[] = {"doom", "-iwad", "/doom1.wad", "-warp", "1", "1",
                           "-skill", "3", "-nosound", "-nomusic", "-config", "/badge.cfg"};
    singletics = true;
    doomgeneric_Create(sizeof(args) / sizeof(args[0]), args);
}
EMSCRIPTEN_KEEPALIVE void badge_tick(void) {
    step++;
    ticks += 1000 / 35;
    /* Wipes block on time in upstream. Keep level transitions instantaneous. */
    extern gamestate_t wipegamestate;
    wipegamestate = gamestate;
    doomgeneric_Tick();
}
EMSCRIPTEN_KEEPALIVE uint32_t *badge_pixels(void) { return DG_ScreenBuffer; }
/* Read-only engine state for tests: tic, map, position, angle, health, ammo, weapon, cheats, game state. */
EMSCRIPTEN_KEEPALIVE int badge_state(int field) {
    player_t *p = &players[consoleplayer];
    switch (field) {
        case 0: return gametic;
        case 1: return gamemap;
        case 2: return p->mo ? p->mo->x : 0;
        case 3: return p->mo ? p->mo->y : 0;
        case 4: return p->mo ? p->mo->angle >> 16 : 0;
        case 5: return p->health;
        case 6: return p->ammo[am_clip];
        case 7: return p->readyweapon;
        case 8: return p->cheats;
        case 9: return gamestate;
        default: return -1;
    }
}
