#pragma once
// Engine-independent policy and interaction checks for the dedicated phone course.
#include <algorithm>
#include <cmath>
#include <cstddef>

namespace GHPhone
{
#define GH_INPUT(Key) Key,
#define GH_SAVE(Key, Initial, Lower, Upper, Whole)
#define GH_FRAME(Key)
enum class Input {
#include "GHPhoneFields.inl"
    Count
};
#undef GH_INPUT
#undef GH_SAVE
#undef GH_FRAME
#define GH_INPUT(Key)
#define GH_SAVE(Key, Initial, Lower, Upper, Whole) Key,
#define GH_FRAME(Key)
enum class Saved {
#include "GHPhoneFields.inl"
    Count
};
#undef GH_SAVE
#undef GH_FRAME
#define GH_SAVE(Key, Initial, Lower, Upper, Whole)
#define GH_FRAME(Key) Key,
enum class Frame {
#include "GHPhoneFields.inl"
    Count
};
#undef GH_SAVE
#undef GH_FRAME
#define GH_SAVE(Key, Initial, Lower, Upper, Whole) {Initial, Lower, Upper, Whole},
#define GH_FRAME(Key)
struct Range { float Start, Min, Max; bool Integer; };
inline constexpr Range Limits[] = {
#include "GHPhoneFields.inl"
};
#undef GH_INPUT
#undef GH_SAVE
#undef GH_FRAME

template<typename Key>
struct Packet
{
    static constexpr int Size = static_cast<int>(Key::Count);
    float Data[Size]{};
    float& operator[](Key Field) { return Data[static_cast<int>(Field)]; }
    float operator[](Key Field) const { return Data[static_cast<int>(Field)]; }
};

using Controls = Packet<Input>;
using Screen = Packet<Frame>;
struct Snapshot : Packet<Saved>
{
    Snapshot()
    {
        for (int I = 0; I < Size; ++I) Data[I] = Limits[I].Start;
    }

    bool Valid() const
    {
        for (int I = 0; I < Size; ++I)
        {
            const Range& R = Limits[I];
            const float V = Data[I];
            if (!std::isfinite(V) || V < R.Min || V > R.Max || (R.Integer && V != std::floor(V))) return false;
        }
        return true;
    }
};
static_assert(sizeof(Limits) / sizeof(Range) == Snapshot::Size);

// Draw the shared material and both water positions behind the loading card.
// A cache count is a queue depth. It can increase or be zero with no cache.
struct Warmup
{
    int Frames = 0;
    int Quiet = 0;
    bool Done = false;

    void Update(Screen& Hud, unsigned Pending)
    {
        if (Done) return;
        ++Frames;
        Quiet = !Pending && Frames > 16 ? Quiet + 1 : 0;
        Done = Quiet >= 3;
        Hud[Frame::warmPhase] = Done ? 0.f : Frames <= 8 ? 1.f : Frames <= 16 ? 2.f : 3.f;
        Hud[Frame::pipelines] = static_cast<float>(Pending);
    }
};

struct Quality
{
    bool Medium = false;
    bool Auto = true;
    int Percent = 75;
    int Over = 0;
    int Under = 0;
    int AtFloor = 0;
    int Frames = 0;
    double WindowMs = 0;
    double WorkMs = 0;
    bool WorkKnown = true;

    void ClearWindow()
    {
        WindowMs = WorkMs = 0;
        Frames = 0;
        WorkKnown = true;
    }

    void Select(bool UseMedium, bool Automatic)
    {
        Medium = UseMedium;
        Auto = Automatic;
        Percent = Medium ? 100 : 75;
        Over = Under = AtFloor = 0;
        ClearWindow();
    }

    void Observe(double ElapsedMs, double BusyMs)
    {
        if (!std::isfinite(ElapsedMs) || ElapsedMs <= 0) return;
        WindowMs += ElapsedMs;
        ++Frames;
        if (BusyMs > 0 && std::isfinite(BusyMs)) WorkMs += BusyMs;
        else WorkKnown = false;
        if (WindowMs < 2000.0) return;
        const int Floor = Medium ? 75 : 50;
        const bool Late = WindowMs / Frames > (1000.0 / 30.0 + 0.001);
        Over = Late ? Over + 1 : 0;
        Under = !Late && WorkKnown && WorkMs / Frames < 30.0 ? Under + 1 : 0;
        AtFloor = Late && Percent == Floor ? AtFloor + 1 : 0;
        if (AtFloor >= 3 && Medium && Auto) Select(false, true);
        else if (Over >= 2)
        {
            Percent = std::max(Floor, Percent - 5);
            Over = 0;
        }
        else if (Under >= 10)
        {
            Percent = std::min(Medium ? 100 : 75, Percent + 5);
            Under = 0;
        }
        ClearWindow();
    }

    void Report(Screen& Out, float Width, float Height) const
    {
        const float Fit = std::min(1280.f / std::max(Width, 1.f), 720.f / std::max(Height, 1.f));
        const float Factor = std::min(1.f, Fit * static_cast<float>(Percent) / 100.f);
        Out[Frame::width] = std::floor(Width * Factor);
        Out[Frame::height] = std::floor(Height * Factor);
        Out[Frame::fullCrowd] = Medium ? 20.f : 12.f;
        Out[Frame::medium] = Medium ? 1.f : 0.f;
        Out[Frame::scale] = Factor * 100.f;
    }
};

// The course uses a camera for the three quickhacks, a counter for dialogue and
// a return pad for repeat traversals. Rewards and ammo here are test fixtures.
enum class Notice { None, Fired, Hit, Empty, Reload, Blade, NoTarget, Bandwidth,
                    Surge, Blind, Ping, Interrupted, Route, Calm, Wake, NoCharge,
                    Approach, Answer, Return, RestoreRejected, Ready };
struct WorldSample
{
    float Distance = 0; // Visible target distance in centimeters, zero without a hit.
    bool AtCounter = false;
    bool AtReturn = false;
    bool Damaged = false;
    int DrawCalls = 0; // Zero means unavailable.
    double WorkMs = 0;
};

struct Run
{
    Quality Tier;
    Snapshot State;
    Screen Hud;
    bool Active = false;
    bool Question = false;
    bool Zoom = false;
    bool Thermal = false;
    bool Warp = false;
    bool Jump = false;
    bool Shot = false;
    bool LastFire = false;
    bool WasPaused = false;
    double TideMs = 0;
    double FireWait = 0;
    double Upload = 0;
    double RouteTime = 0;
    int Hack = 0;
    int RequestedTier = -1;

    void Notify(Notice Id) { Hud[Frame::message] = static_cast<float>(Id); }

    void ResetInputs()
    {
        Hack = 0;
        Upload = 0;
        LastFire = false;
        Question = false;
        Zoom = Thermal = false;
        Shot = Jump = false;
        Tier.ClearWindow();
    }

    bool Restore(const Snapshot& Value)
    {
        if (!Value.Valid()) return false;
        ResetInputs();
        State = Value;
        TideMs = static_cast<double>(Value[Saved::tideTime]) * 1000.;
        RouteTime = FireWait = 0;
        Warp = true;
        return true;
    }

    bool Running(const Controls& In) const
    {
        return In[Input::version] == 1 && !In[Input::paused] && !Question;
    }

    void Trigger(const Controls& In, const WorldSample& World)
    {
        const int Weapon = static_cast<int>(State[Saved::weapon]);
        const Saved Magazine = Weapon == 1 ? Saved::sparrow : Weapon == 2 ? Saved::rattle : Saved::bellows;
        float& Rounds = State[Magazine];
        if (In[Input::reload] && Weapon != 4)
        {
            const float Capacity = Weapon == 1 ? 12.f : Weapon == 2 ? 30.f : 6.f;
            const float Count = std::min(Capacity - Rounds, State[Saved::reserve]);
            State[Saved::reserve] -= Count;
            Rounds += Count;
            Notify(Notice::Reload);
        }
        if (In[Input::fire] && (!LastFire || Weapon == 2) && FireWait <= 0)
        {
            FireWait = Weapon == 2 ? .1 : .25;
            if (Weapon != 4 && Rounds <= 0) { Notify(Notice::Empty); return; }
            if (Weapon != 4) Rounds -= 1;
            Shot = true;
            const bool Hit = World.Distance > 0 && (Weapon != 4 || World.Distance <= 220);
            if (Hit) State[Saved::hits] = std::min(9999.f, State[Saved::hits] + 1);
            Notify(Hit ? Notice::Hit : Weapon == 4 ? Notice::Blade : Notice::Fired);
        }
    }

    void Quickhack(const Controls& In, const WorldSample& World, double Dt)
    {
        const bool Visible = World.Distance > 0 && World.Distance <= 2500;
        if (In[Input::hack] && !Hack && In[Input::scan])
        {
            const int Pick = static_cast<int>(In[Input::hack]);
            const float Cost = Pick == 1 ? 20.f : Pick == 2 ? 15.f : 10.f;
            if (!Visible) Notify(Notice::NoTarget);
            else if (State[Saved::bandwidth] < Cost) Notify(Notice::Bandwidth);
            else if (Pick >= 1 && Pick <= 3)
            {
                State[Saved::bandwidth] -= Cost;
                Hack = Pick;
                Upload = 1.0;
            }
        }
        if (!Hack) return;
        if (!Visible || World.Damaged)
        {
            Hack = 0;
            Upload = 0;
            Notify(Notice::Interrupted);
            return;
        }
        Upload -= Dt;
        if (Upload <= 1.e-6)
        {
            State[Saved::hacks] = std::min(9999.f, State[Saved::hacks] + 1);
            Notify(Hack == 1 ? Notice::Surge : Hack == 2 ? Notice::Blind : Notice::Ping);
            Upload = 0;
            Hack = 0;
            Hud[Frame::checkpoint] = 1;
        }
    }

    void Tick(const Controls& In, const Snapshot* RestoreFrom, const WorldSample& World, double FrameMs)
    {
        Hud = {};
        Shot = Jump = Warp = false;
        if (In[Input::version] != 1) return;
        const int Choice = In[Input::automatic] ? 2 : In[Input::medium] ? 1 : 0;
        if (RequestedTier != Choice)
        {
            Tier.Select(In[Input::medium] != 0, In[Input::automatic] != 0);
            RequestedTier = Choice;
        }
        if (!Active) { Active = true; Notify(Notice::Ready); }
        if (In[Input::restore])
        {
            const bool Ok = RestoreFrom && Restore(*RestoreFrom);
            Hud[Frame::restored] = Ok ? 1.f : -1.f;
            if (!Ok) Notify(Notice::RestoreRejected);
        }
        if (In[Input::paused])
        {
            if (!WasPaused) ResetInputs();
            WasPaused = true;
            return;
        }
        // A hidden tab may freeze before it sends even one paused frame.
        const bool Resuming = In[Input::resumed] != 0;
        if (Resuming && !WasPaused) ResetInputs();
        const double Ms = WasPaused || Resuming || Warp ? 0.0 : FrameMs;
        WasPaused = false;
        const double Dt = std::clamp(Ms * .001, 0.0, .25);
        Hud[Frame::draws] = static_cast<float>(World.DrawCalls);
        Hud[Frame::frameMs] = static_cast<float>(Ms);
        Tier.Observe(Ms, World.WorkMs);
        Tier.Report(Hud, In[Input::viewWidth], In[Input::viewHeight]);
        if (Question && In[Input::answer] >= 1 && In[Input::answer] <= 4)
        {
            Question = false;
            State[Saved::dialogue] = In[Input::answer];
            Hud[Frame::checkpoint] = 1;
            Notify(Notice::Answer);
        }
        if (!Question && In[Input::interact])
        {
            if (World.AtCounter) Question = true;
            else if (World.AtReturn)
            {
                const Snapshot Start;
                for (Saved Position : {Saved::x, Saved::y, Saved::z, Saved::yaw, Saved::pitch})
                    State[Position] = Start[Position];
                State[Saved::laps] = std::min(9999.f, State[Saved::laps] + 1);
                Warp = true;
                Hud[Frame::checkpoint] = 1;
                Notify(Notice::Return);
            }
            else Notify(Notice::Approach);
        }
        Hud[Frame::question] = Question ? 1.f : 0.f;
        if (Question) return;
        // Preserve wall time across hitches. Round only the exported value, never the next interval.
        TideMs = std::fmod(TideMs + std::max(0.0, Ms), 720000.);
        State[Saved::tideTime] = static_cast<float>(TideMs / 1000.);
        State[Saved::yaw] = std::remainder(State[Saved::yaw] + In[Input::lookX] * 135.f, 360.f);
        State[Saved::pitch] = std::clamp(State[Saved::pitch] + In[Input::lookY] * 110.f, -85.f, 85.f);
        Jump = In[Input::jump] != 0;
        if (In[Input::weapon] >= 1 && In[Input::weapon] <= 4) State[Saved::weapon] = In[Input::weapon];
        if (In[Input::ammunition] >= 1 && In[Input::ammunition] <= 3) State[Saved::ammunition] = In[Input::ammunition];
        if (In[Input::zoom]) Zoom = !Zoom;
        if (In[Input::thermal]) Thermal = !Thermal;
        if (!In[Input::scan]) Zoom = Thermal = false;
        FireWait = std::max(0.0, FireWait - Dt);
        Trigger(In, World);
        LastFire = In[Input::fire] != 0;
        if (State[Saved::charges] < 3)
        {
            State[Saved::chargeTime] += static_cast<float>(Dt);
            if (State[Saved::chargeTime] >= 60)
            {
                State[Saved::chargeTime] = 0;
                State[Saved::charges] += 1;
            }
        }
        RouteTime = std::max(0.0, RouteTime - Dt);
        if (In[Input::lull])
        {
            if (State[Saved::charges] > 0)
            {
                State[Saved::charges] -= 1;
                const float Pick = In[Input::lull];
                if (Pick == 1) RouteTime = 8;
                Notify(Pick == 1 ? Notice::Route : Pick == 2 ? Notice::Calm : Notice::Wake);
            }
            else Notify(Notice::NoCharge);
        }
        if (!Hack) State[Saved::bandwidth] = std::min(100.f, State[Saved::bandwidth] + static_cast<float>(Dt) * 8.f);
        Quickhack(In, World, Dt);
        Hud[Frame::targetDistance] = World.Distance;
        Hud[Frame::scan] = In[Input::scan];
        Hud[Frame::thermal] = Thermal ? 1.f : 0.f;
        Hud[Frame::zoom] = Zoom ? 1.f : 0.f;
        Hud[Frame::upload] = static_cast<float>(Upload);
        Hud[Frame::route] = RouteTime > 0 ? 1.f : 0.f;
    }
};
} // namespace GHPhone
