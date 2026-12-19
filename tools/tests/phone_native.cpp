#include "GHPhoneWire.h"
#include <cassert>
#include <cstdio>
#include <limits>

using namespace GHPhone;

static Controls Keys()
{
    Controls C;
    C[Input::version] = 1;
    C[Input::viewWidth] = 1920;
    C[Input::viewHeight] = 1080;
    return C;
}

static void Window(Quality& Q, bool Slow, bool Known = true)
{
    const int Count = Slow ? 50 : 80;
    for (int I = 0; I < Count; ++I) Q.Observe(Slow ? 40.0 : 25.0, Known ? 20.0 : 0.0);
}

static void Presets()
{
    Quality Q;
    Screen H;
    Q.Select(true, true);
    Q.Report(H, 1920, 1080);
    assert(H[Frame::width] == 1280 && H[Frame::height] == 720 && H[Frame::fullCrowd] == 20);
    Window(Q, true);
    assert(Q.Percent == 100);
    Window(Q, true);
    assert(Q.Percent == 95);
    for (int I = 0; I < 10; ++I) Window(Q, false, false);
    assert(Q.Percent == 95);
    for (int I = 0; I < 10; ++I) Window(Q, false);
    assert(Q.Percent == 100);
    for (int I = 0; I < 12; ++I) Window(Q, true);
    assert(Q.Percent == 75 && Q.Medium);
    Window(Q, true);
    assert(!Q.Medium && Q.Percent == 75);
    Q.Report(H, 1920, 1080);
    assert(H[Frame::width] == 960 && H[Frame::height] == 540 && H[Frame::fullCrowd] == 12);
    Q.Report(H, 2532, 1170);
    assert(H[Frame::width] <= 960 && H[Frame::height] <= 540);
    assert(std::abs(H[Frame::width] / H[Frame::height] - 2532.f / 1170.f) < .01f);
    for (int I = 0; I < 100; ++I) Window(Q, true);
    assert(!Q.Medium && Q.Percent == 50);
    Q.Select(true, false);
    for (int I = 0; I < 100; ++I) Window(Q, true);
    assert(Q.Medium && Q.Percent == 75);
    std::puts("tier limits, hysteresis, auto fallback, manual lock and aspect ratio PASS");
}

static void Saves()
{
    Run Game;
    Snapshot A;
    assert(A.Valid());
    for (int I = 0; I < Snapshot::Size; ++I)
    {
        for (float Bad : { Limits[I].Min - 1.f, Limits[I].Max + 1.f,
                           std::numeric_limits<float>::quiet_NaN(), std::numeric_limits<float>::infinity() })
        {
            Snapshot Broken;
            Broken.Data[I] = Bad;
            assert(!Game.Restore(Broken));
            assert(Game.State.Valid());
        }
        if (Limits[I].Integer)
        {
            Snapshot Broken;
            Broken.Data[I] += .5f;
            assert(!Game.Restore(Broken));
        }
    }
    A[Saved::sparrow] = 7;
    A[Saved::x] = -2000;
    A[Saved::tideTime] = 648;
    assert(Game.Restore(A) && Game.Warp);
    Game.Tick(Keys(), nullptr, {}, 30);
    assert(Game.State[Saved::sparrow] == 7 && Game.State[Saved::tideTime] > 648);
    std::puts("all snapshot field bounds, invalid values and restore PASS");
}

static void Actions()
{
    Run Game;
    WorldSample Sample;
    Sample.Distance = 1700;
    Controls C = Keys();
    C[Input::fire] = 1;
    Game.Tick(C, nullptr, Sample, 33);
    assert(Game.Shot && Game.State[Saved::hits] == 1 && Game.State[Saved::sparrow] == 11);
    for (int I = 0; I < 90; ++I) Game.Tick(C, nullptr, Sample, 33);
    assert(Game.State[Saved::sparrow] == 11);
    C = Keys();
    C[Input::reload] = 1;
    Game.Tick(C, nullptr, Sample, 33);
    assert(Game.State[Saved::reserve] == 95 && Game.State[Saved::sparrow] == 12);
    C = Keys();
    C[Input::weapon] = 2;
    C[Input::fire] = 1;
    for (int I = 0; I < 10; ++I) Game.Tick(C, nullptr, Sample, 50);
    assert(Game.State[Saved::rattle] == 25 && Game.State[Saved::hits] == 6);
    Game.Tick(Keys(), nullptr, Sample, 100);
    C[Input::weapon] = 4;
    Game.Tick(C, nullptr, Sample, 33);
    assert(Game.Shot && Game.State[Saved::hits] == 6);
    Game.Tick(Keys(), nullptr, Sample, 250);
    Sample.Distance = 200;
    Game.Tick(C, nullptr, Sample, 33);
    assert(Game.State[Saved::hits] == 7);
    C = Keys();
    C[Input::scan] = 1;
    C[Input::hack] = 1;
    Sample.Distance = 2501;
    Game.Tick(C, nullptr, Sample, 20);
    assert(!Game.Hack && Game.State[Saved::bandwidth] == 100);
    Sample.Distance = 2500;
    Game.Tick(C, nullptr, Sample, 20);
    assert(Game.Hack && Game.State[Saved::bandwidth] == 80);
    Sample.Damaged = true;
    Game.Tick(Keys(), nullptr, Sample, 20);
    assert(!Game.Hack && Game.State[Saved::hacks] == 0);
    Sample.Damaged = false;
    for (int N = 1; N < 4; ++N)
    {
        C[Input::hack] = static_cast<float>(N);
        Game.Tick(C, nullptr, Sample, 20);
        for (int I = 0; I < 48; ++I) Game.Tick(Keys(), nullptr, Sample, 20);
        assert(Game.Hack && Game.State[Saved::hacks] == N - 1);
        Game.Tick(Keys(), nullptr, Sample, 20);
        assert(!Game.Hack && Game.State[Saved::hacks] == N && Game.Hud[Frame::checkpoint]);
    }
    std::puts("magazines, fire cadence, melee range, line of sight, upload time and interruption PASS");
}

static void Lifecycle()
{
    Warmup Loading;
    Screen Overlay;
    for (int I = 0; I < 16; ++I)
    {
        Loading.Update(Overlay, 0);
        assert(!Loading.Done && Overlay[Frame::warmPhase] == (I < 8 ? 1 : 2));
    }
    Loading.Update(Overlay, 0);
    Loading.Update(Overlay, 0);
    Loading.Update(Overlay, 12);
    assert(Overlay[Frame::warmPhase] == 3 && Overlay[Frame::pipelines] == 12);
    Loading.Update(Overlay, 0);
    Loading.Update(Overlay, 0);
    assert(!Loading.Done);
    Loading.Update(Overlay, 0);
    assert(Loading.Done && Overlay[Frame::warmPhase] == 0);
    Run Game;
    Controls C = Keys();
    WorldSample Sample;
    C[Input::interact] = 1;
    Sample.AtCounter = true;
    Game.Tick(C, nullptr, Sample, 50);
    assert(Game.Question && !Game.Running(C));
    C = Keys();
    C[Input::answer] = 4;
    Game.Tick(C, nullptr, Sample, 33);
    assert(!Game.Question && Game.State[Saved::dialogue] == 4);
    C = Keys();
    C[Input::interact] = 1;
    Sample.AtCounter = false;
    Sample.AtReturn = true;
    for (int I = 1; I <= 5; ++I)
    {
        Game.Tick(C, nullptr, Sample, 33);
        assert(Game.State[Saved::laps] == I && Game.Warp);
        Game.Tick(Keys(), nullptr, Sample, 33);
    }
    const float Time = Game.State[Saved::tideTime];
    C[Input::paused] = 1;
    Game.Tick(C, nullptr, Sample, 120000);
    Game.Tick(Keys(), nullptr, Sample, 30000);
    assert(Game.State[Saved::tideTime] == Time && Game.State[Saved::laps] == 5);
    Sample.Distance = 1300;
    C = Keys();
    C[Input::scan] = C[Input::hack] = 1;
    Game.Tick(C, nullptr, Sample, 30);
    assert(Game.Hack == 1);
    C = Keys();
    C[Input::resumed] = C[Input::fire] = 1;
    const float BeforeFreeze = Game.State[Saved::tideTime];
    Game.Tick(C, nullptr, Sample, 400000);
    assert(Game.State[Saved::tideTime] == BeforeFreeze && !Game.Hack && Game.Shot);
    assert(Game.Hud[Frame::frameMs] == 0);
    assert(Game.Restore(Snapshot{}));
    int Changes = 0;
    for (int I = 0; I < 108000; ++I)
    {
        const bool High = Game.State[Saved::tideTime] < 360;
        Game.Tick(Keys(), nullptr, Sample, 50);
        Changes += High != (Game.State[Saved::tideTime] < 360);
        assert(Game.State.Valid());
    }
    assert(Changes == 15 && Game.State[Saved::tideTime] == 360);
    Game.Tick(Keys(), nullptr, Sample, 750);
    assert(Game.State[Saved::tideTime] == 360.75f);
    std::puts("loading guard, dialogue, five course returns, pause, resume and 90 simulated minutes PASS");
}

int main()
{
    Presets();
    Saves();
    Actions();
    Lifecycle();
}
