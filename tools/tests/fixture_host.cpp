// Standalone adapter for FixtureSession. This exercises C++ state transitions
// and disk persistence on a build host without Unreal. It never reports frames.
#include "FixtureSession.h"

#include <cmath>
#include <fstream>
#include <iostream>
#include <map>
#include <sstream>

namespace
{
using GHFixture::FPose;
struct FLocalHost final : GHFixture::IHost
{
    FPose Pawn;
    std::map<std::string, FPose> Points;
    std::vector<FPose> Proxies;

    FPose GetPose() const override { return Pawn; }
    bool MoveTo(const FPose& NewPose) override { Pawn = NewPose; return true; }

    bool FindPoint(const std::string& Name, FPose& Out) const override
    {
        const auto It = Points.find(Name);
        if (It == Points.end()) return false;
        Out = It->second;
        return true;
    }

    bool SpawnProxy(const std::string&, const FPose& Pose) override
    {
        Proxies.push_back(Pose);
        return true;
    }

    bool TraceProxy() const override
    {
        // A straight, unobstructed +X lane, not a simulation of UE collision.
        for (const auto& T : Proxies)
            if (T.X > Pawn.X && T.X - Pawn.X <= 10000 &&
                std::abs(T.Y-Pawn.Y) <= 40 && std::abs(T.Z-Pawn.Z) <= 70) return true;
        return false;
    }

    static bool Write(const char* Name, const std::string& Data)
    {
        std::ofstream File(Name);
        return static_cast<bool>(File << Data << std::flush);
    }
    bool WriteSlot(const std::string& Data) const override { return Write("slot.txt", Data); }
    bool ReadSlot(std::string& Data) const override
    {
        std::ifstream File("slot.txt");
        if (!File) return false;
        std::ostringstream Buffer;
        Buffer << File.rdbuf();
        Data = Buffer.str();
        return !File.bad();
    }
    bool WriteDump(const std::string& Data) const override { return Write("state.json", Data); }
};
}

int main(int argc, char** argv)
{
    if (argc != 2) return 2;
    FLocalHost Host;
    std::ifstream Markers("points.txt");
    std::string Name;
    FPose P;
    while (Markers >> Name >> P.X >> P.Y >> P.Z) Host.Points[Name] = P;
    if (!Host.FindPoint("Start", Host.Pawn)) return 2;
    GHFixture::FSession Session(argv[1]);
    std::ifstream Script("commands.txt");
    std::ofstream Events("events.jsonl");
    if (!Script || !Events) return 2;
    std::string Line, Error;
    while (std::getline(Script, Line))
    {
        if (!Session.Execute(Host, Line, Error))
        {
            std::cerr << "Rejected " << Line << ": " << Error << '\n';
            Host.WriteDump(Session.Snapshot(Host));
            return 1;
        }
        Events << Session.Snapshot(Host) << '\n';
    }
    Events.flush();
    return Events.good() && Session.Execute(Host, "gh dump", Error) ? 0 : 2;
}
