#pragma once
#include "GHPhoneRun.h"

// Include in one translation unit only. No UE loader symbols or exported C++
// function names are required. The host owns a same-origin frame on one thread.
#if defined(__EMSCRIPTEN__)
#include <emscripten.h>

EM_JS(int, GHReadPhone, (float* values, int length, float* restore, int count), {
    if (typeof window === 'undefined' || window.parent === window) return 0;
    var host;
    try { host = window.parent['GlassHarborPhone']; } catch (_) { return 0; }
    if (!host) return 0;
    var start = Number(values) / 4;
    var offset = Number(restore) / 4;
    return host['read'](HEAPF32.subarray(start, start + length),
                        HEAPF32.subarray(offset, offset + count)) ? 1 : 0;
});

EM_JS(void, GHSendPhone, (const float* state, int count, const float* hud, int length), {
    var host;
    try { host = window.parent['GlassHarborPhone']; } catch (_) { return; }
    if (!host) return;
    var start = Number(state) / 4;
    var offset = Number(hud) / 4;
    host['commit'](HEAPF32.subarray(start, start + count),
                   HEAPF32.subarray(offset, offset + length), HEAPU8.byteLength);
});
#endif

namespace GHPhone
{
struct Connection
{
    Controls Keys;
    Snapshot Restore;

    bool Read()
    {
        Keys = {};
#if defined(__EMSCRIPTEN__)
        return GHReadPhone(Keys.Data, Controls::Size, Restore.Data, Snapshot::Size) != 0
            && Keys[Input::version] == 1;
#else
        return false;
#endif
    }

    void Send(const Run& Game) const
    {
#if defined(__EMSCRIPTEN__)
        GHSendPhone(Game.State.Data, Snapshot::Size, Game.Hud.Data, Screen::Size);
#else
        (void) Game;
#endif
    }
};
} // namespace GHPhone
