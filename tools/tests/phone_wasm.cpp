// Compile this test driver with em++ only. No renderer or alternate game loop.
#include "GHPhoneWire.h"

#if !defined(__EMSCRIPTEN__)
#error "Run the native phone tests with phone_native.cpp instead"
#endif

namespace
{
GHPhone::Run Game;
GHPhone::Connection Link;
GHPhone::Warmup Loading;
}

// Deterministic calls from the browser test drive the real shared path. No UE claims.
extern "C" EMSCRIPTEN_KEEPALIVE int TestFrame(double Elapsed, int Draws, double Busy, float Distance, int Zone)
{
    if (!Link.Read()) return 0;
    GHPhone::WorldSample World{Distance, Zone == 1, Zone == 2, Zone == 3, Draws, Busy};
    Game.Tick(Link.Keys, &Link.Restore, World, Loading.Done ? Elapsed : 0.);
    Loading.Update(Game.Hud, Zone == 4 ? 5 : 0);
    Link.Send(Game);
    return Game.State.Valid() ? 1 : -1;
}
