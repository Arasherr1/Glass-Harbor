#pragma once

// Player and command semantics for the development fixtures only. No UE types
// here so the same code can be exercised before an editor build is available.
#include <array>
#include <string>
#include <vector>

namespace GHFixture
{
struct FPose
{
    double X = 0;
    double Y = 0;
    double Z = 0;
    double Pitch = 0;
    double Yaw = 0;
};

struct IHost
{
    virtual ~IHost() = default;
    virtual FPose GetPose() const = 0;
    virtual bool MoveTo(const FPose& Pose) = 0;
    virtual bool FindPoint(const std::string& Name, FPose& Out) const = 0;
    virtual bool SpawnProxy(const std::string& Type, const FPose& Pose) = 0;
    virtual bool TraceProxy() const = 0;
    virtual bool WriteSlot(const std::string& Data) const = 0;
    virtual bool ReadSlot(std::string& Data) const = 0;
    virtual bool WriteDump(const std::string& Data) const = 0;
};

class FSession
{
public:
    explicit FSession(const std::string& TestMap) : Map(TestMap) {}
    // Commands use the same grammar in the console, functional tests and CLI.
    bool Execute(IHost& Host, const std::string& Line, std::string& Error);
    std::string Snapshot(const IHost& Host) const;

private:
    struct FPlayer
    {
        int Health = 100;
        bool God = false;
        int Equipped = -1;
        std::array<int, 4> Ammo = {-1, -1, -1, -1};
        std::array<bool, 3> Implants = {};
        std::array<int, 5> Quests = {};
        int Shots = 0;
        int Hits = 0;
    } Player;

    struct FProxy
    {
        std::string Type;
        std::string Point;
        FPose Pose;
    };
    std::string Map;
    std::vector<FProxy> Targets;
    std::string EncodeSlot(const FPose& Pose) const;
    bool Restore(IHost& Host, const std::string& Data);
};
} // namespace GHFixture
