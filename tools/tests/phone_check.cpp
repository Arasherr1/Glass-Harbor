// Offline browser diagnostic. Exercises the actual course logic with fixed input, no game or renderer.
#include "GHPhoneRun.h"

extern "C" int PhoneCheck()
{
    using namespace GHPhone;
    Controls C;
    C[Input::version] = 1;
    C[Input::viewWidth] = 1920;
    C[Input::viewHeight] = 1080;
    C[Input::medium] = 1;
    C[Input::fire] = 1;
    WorldSample Sample;
    Sample.Distance = 1680;
    Run Game;
    Game.Tick(C, nullptr, Sample, 33);
    if (Game.State[Saved::sparrow] != 11 || Game.State[Saved::hits] != 1) return 1;
    if (Game.Hud[Frame::width] != 1280 || Game.Hud[Frame::height] != 720) return 2;
    const Snapshot SavedGame = Game.State;
    C[Input::fire] = 0;
    C[Input::medium] = 0;
    C[Input::scan] = C[Input::hack] = 1;
    Game.Tick(C, nullptr, Sample, 50);
    if (!Game.Hack || Game.Hud[Frame::width] != 960 || Game.Hud[Frame::height] != 540) return 3;
    C[Input::hack] = 0;
    for (int I = 0; I < 19; ++I) Game.Tick(C, nullptr, Sample, 50);
    if (Game.State[Saved::hacks] != 1) return 4;
    C[Input::restore] = 1;
    Game.Tick(C, &SavedGame, Sample, 33);
    if (Game.State[Saved::hacks] != 0 || Game.Hud[Frame::restored] != 1) return 5;
    C[Input::restore] = 0;
    C[Input::resumed] = 1;
    Game.Tick(C, nullptr, Sample, 400000);
    if (Game.State[Saved::tideTime] != SavedGame[Saved::tideTime]) return 6;
    C[Input::resumed] = 0;
    Game.Tick(C, nullptr, Sample, 360000);
    if (!Game.State.Valid() || Game.State[Saved::tideTime] < 360) return 7;
    return 0;
}
