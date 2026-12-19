#include "FixtureSession.h"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <locale>
#include <sstream>

namespace GHFixture
{
namespace
{
constexpr const char* Weapons[] = {"Sparrow", "Rattle", "Bellows", "Arc-blade"};
// Deterministic test loads only. The blade uses a possession flag, not ammo.
constexpr int TestLoads[] = {12, 24, 6, 0};
constexpr const char* Implants[] = {"Halo", "Spring", "Arc"};
constexpr const char* Enemies[] = {"Scrapper", "Torchbearer", "Guard", "Suppressor", "WardenDrone"};
constexpr const char* Quests[] = {"Lullaby", "DryDockDebt", "StaticChoir", "LostLease", "WardNineLullaby"};
constexpr const char* States[] = {"NotStarted", "Active", "Complete", "Failed"};

template<size_t N>
int IndexOf(const char* const (&Names)[N], const std::string& Name)
{
    for (size_t I = 0; I < N; ++I)
    {
        if (Name == Names[I]) return static_cast<int>(I);
    }
    return -1;
}

bool IsIdentifier(const std::string& Text)
{
    return !Text.empty() && Text.find_first_not_of(
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_") == std::string::npos;
}

void WritePose(std::ostream& Out, const FPose& Pose)
{
    Out << '[' << Pose.X << ',' << Pose.Y << ',' << Pose.Z << ',' << Pose.Pitch << ',' << Pose.Yaw << ']';
}
} // namespace

bool FSession::Execute(IHost& Host, const std::string& Line, std::string& Error)
{
    Error.clear();
    const auto Reject = [&Error](const char* Why) { Error = Why; return false; };
    std::istringstream Input(Line);
    Input.imbue(std::locale::classic());
    std::vector<std::string> Args;
    std::string Word;
    while (Input >> Word) Args.push_back(Word);
    if (!Args.empty() && Args.front() == "gh") Args.erase(Args.begin());
    if (Args.empty()) return Reject("Expected a gh command");
    const auto& Op = Args[0];

    if (Op == "teleport" && Args.size() == 2)
    {
        FPose Pose;
        if (!Host.FindPoint(Args[1], Pose)) return Reject("Unknown teleport point");
        return Host.MoveTo(Pose) || Reject("Could not move the pawn");
    }
    if (Op == "give" && Args.size() == 3)
    {
        if (Args[1] == "weapon")
        {
            const int Index = IndexOf(Weapons, Args[2]);
            if (Index < 0) return Reject("Unknown weapon");
            Player.Equipped = Index;
            Player.Ammo[Index] = TestLoads[Index];
        }
        else if (Args[1] == "implant")
        {
            const int Index = IndexOf(Implants, Args[2]);
            if (Index < 0) return Reject("Unknown implant");
            Player.Implants[Index] = true;
        }
        else return Reject("Use give weapon or give implant");
        return true;
    }
    if (Op == "spawn" && Args.size() == 3)
    {
        if (IndexOf(Enemies, Args[1]) < 0) return Reject("Unknown enemy type");
        FPose Pose;
        if (!IsIdentifier(Args[2]) || !Host.FindPoint(Args[2], Pose)) return Reject("Unknown spawn point");
        if (Targets.size() >= 64) return Reject("Proxy limit reached");
        if (!Host.SpawnProxy(Args[1], Pose)) return Reject("Proxy could not spawn");
        Targets.push_back({Args[1], Args[2], Pose});
        return true;
    }
    if (Op == "fire" && Args.size() == 1)
    {
        if (Player.Health == 0) return Reject("Player is down");
        if (Player.Equipped < 0 || Player.Ammo[Player.Equipped] <= 0) return Reject("No loaded gun");
        --Player.Ammo[Player.Equipped];
        ++Player.Shots;
        if (Host.TraceProxy()) ++Player.Hits;
        return true;
    }
    if (Op == "damage" && Args.size() == 2)
    {
        int Amount = 0;
        std::istringstream Number(Args[1]);
        if (!(Number >> Amount) || !Number.eof() || Amount <= 0) return Reject("Expected positive integer damage");
        if (!Player.God) Player.Health = std::max(0, Player.Health - Amount);
        return true;
    }
    if (Op == "god" && Args.size() <= 2)
    {
        if (Args.size() == 1 || Args[1] == "toggle") Player.God = !Player.God;
        else if (Args[1] == "on" || Args[1] == "off") Player.God = Args[1] == "on";
        else return Reject("Expected god on, off or toggle");
        return true;
    }
    if ((Op == "quest" || Op == "advance") && Args.size() == 3)
    {
        const int Quest = IndexOf(Quests, Args[1]);
        const int NewState = IndexOf(States, Args[2]);
        if (Quest < 0 || NewState < 0) return Reject("Unknown quest or quest state");
        const int Old = Player.Quests[Quest];
        if (Op == "advance" && !((Old == 0 && NewState == 1) || (Old == 1 && NewState >= 2)))
            return Reject("Invalid quest transition");
        Player.Quests[Quest] = NewState;
        return true;
    }
    if (Op == "save" && Args.size() == 1)
        return Host.WriteSlot(EncodeSlot(Host.GetPose())) || Reject("Could not write player slot");
    if (Op == "load" && Args.size() == 1)
    {
        std::string Data;
        return (Host.ReadSlot(Data) && Restore(Host, Data)) || Reject("Missing or invalid player slot");
    }
    if (Op == "dump" && Args.size() == 1)
        return Host.WriteDump(Snapshot(Host)) || Reject("Could not write JSON snapshot");
    return Reject("Unknown command or wrong argument count");
}

std::string FSession::EncodeSlot(const FPose& Pose) const
{
    std::ostringstream Out;
    Out.imbue(std::locale::classic());
    Out << "GH_PLAYER_1 " << Map << ' ' << Player.Health << ' ' << Player.God << ' '
        << Player.Equipped << ' ' << Player.Shots << ' ' << Player.Hits;
    for (int Count : Player.Ammo) Out << ' ' << Count;
    for (bool Owned : Player.Implants) Out << ' ' << Owned;
    for (int State : Player.Quests) Out << ' ' << State;
    Out << std::setprecision(17) << ' ' << Pose.X << ' ' << Pose.Y << ' ' << Pose.Z
        << ' ' << Pose.Pitch << ' ' << Pose.Yaw;
    return Out.str();
}

bool FSession::Restore(IHost& Host, const std::string& Data)
{
    std::istringstream In(Data);
    In.imbue(std::locale::classic());
    std::string Version, SavedMap, Extra;
    FPlayer Next;
    FPose Pose;
    if (!(In >> Version >> SavedMap >> Next.Health >> Next.God >> Next.Equipped >> Next.Shots >> Next.Hits)
        || Version != "GH_PLAYER_1" || Map != SavedMap || Next.Health < 0 || Next.Health > 100
        || Next.Hits < 0 || Next.Hits > Next.Shots || Next.Shots > 100000000
        || Next.Equipped < -1 || Next.Equipped >= static_cast<int>(Next.Ammo.size())) return false;
    for (size_t I = 0; I < Next.Ammo.size(); ++I)
    {
        int& Count = Next.Ammo[I];
        if (!(In >> Count) || Count < -1 || Count > TestLoads[I]) return false;
    }
    if (Next.Equipped >= 0 && Next.Ammo[Next.Equipped] < 0) return false;
    for (bool& Owned : Next.Implants) if (!(In >> Owned)) return false;
    for (int& State : Next.Quests) if (!(In >> State) || State < 0 || State > 3) return false;
    if (!(In >> Pose.X >> Pose.Y >> Pose.Z >> Pose.Pitch >> Pose.Yaw) || (In >> Extra)) return false;
    for (double V : {Pose.X, Pose.Y, Pose.Z, Pose.Pitch, Pose.Yaw})
        if (!std::isfinite(V) || std::abs(V) > 1000000) return false;
    if (!Host.MoveTo(Pose)) return false;
    Player = Next;
    return true;
}

std::string FSession::Snapshot(const IHost& Host) const
{
    // All strings here are fixed identifiers or validated map and marker names.
    std::ostringstream Out;
    Out.imbue(std::locale::classic());
    Out << std::boolalpha << std::setprecision(15)
        << R"({"schema":1,"map":")" << (IsIdentifier(Map) ? Map : "Unknown") << R"(","pose":)";
    WritePose(Out, Host.GetPose());
    Out << R"(,"health":)" << Player.Health << R"(,"god":)" << Player.God
        << R"(,"shots":)" << Player.Shots << R"(,"hits":)" << Player.Hits
        << R"(,"equipped":")" << (Player.Equipped < 0 ? "" : Weapons[Player.Equipped])
        << R"(","weapons":{)";
    bool First = true;
    for (size_t I = 0; I < Player.Ammo.size(); ++I)
    {
        if (Player.Ammo[I] < 0) continue;
        if (!First) Out << ',';
        Out << '"' << Weapons[I] << R"(":)" << Player.Ammo[I];
        First = false;
    }
    Out << R"(},"implants":[)";
    First = true;
    for (size_t I = 0; I < Player.Implants.size(); ++I)
    {
        if (!Player.Implants[I]) continue;
        if (!First) Out << ',';
        Out << '"' << Implants[I] << '"';
        First = false;
    }
    Out << R"(],"quests":{)";
    for (size_t I = 0; I < Player.Quests.size(); ++I)
    {
        if (I) Out << ',';
        Out << '"' << Quests[I] << R"(":")" << States[Player.Quests[I]] << '"';
    }
    Out << R"(},"enemies":[)";
    First = true;
    for (const auto& Proxy : Targets)
    {
        if (!First) Out << ',';
        Out << R"({"type":")" << Proxy.Type << R"(","point":")" << Proxy.Point << R"(","pose":)";
        WritePose(Out, Proxy.Pose);
        Out << '}';
        First = false;
    }
    Out << "]}";
    return Out.str();
}
} // namespace GHFixture
