#include "GHFixtureGameMode.h"

#include "Camera/CameraActor.h"
#include "CollisionQueryParams.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/HitResult.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/TargetPoint.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "FixtureSession.h"
#include "GHFrameCapture.h"
#include "GameFramework/DefaultPawn.h"
#include "GameFramework/PawnMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "HAL/FileManager.h"
#include "HAL/IConsoleManager.h"
#include "HAL/PlatformMisc.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Guid.h"
#include "Misc/PackageName.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "UnrealClient.h"

DEFINE_LOG_CATEGORY_STATIC(LogHarborFixture, Log, All);

namespace
{
const FName ProxyTag(TEXT("GH_TestProxy"));

void HandleGH(const TArray<FString>& Args, UWorld* World)
{
    AGHFixtureGameMode* Mode = World ? World->GetAuthGameMode<AGHFixtureGameMode>() : nullptr;
    if (Mode) Mode->RunCommand(FString::Join(Args, TEXT(" ")));
    else UE_LOG(LogHarborFixture, Warning, TEXT("gh is available only on a Glass Harbor test map"));
}

FAutoConsoleCommandWithWorldAndArgs GHConsoleCommand(
    TEXT("gh"), TEXT("Glass Harbor test commands. See Docs/TOOLS.md."),
    FConsoleCommandWithWorldAndArgsDelegate::CreateStatic(&HandleGH));

bool SaveText(const FString& Path, const FString& Data)
{
    return FFileHelper::SaveStringToFile(Data, *Path, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}

template<class T>
T* FindMarker(UWorld* World, const FName Category, const FString& Key)
{
    const FName Marker(*Key);
    for (TActorIterator<T> It(World); It; ++It)
    {
        if (It->ActorHasTag(Category) && It->ActorHasTag(Marker)) return *It;
    }
    return nullptr;
}

FString Argument(const TCHAR* Key)
{
    FString Result;
    FParse::Value(FCommandLine::Get(), Key, Result);
    return Result;
}
}

// Owned only by the selected GameMode. This object does not outlive its world.
struct FGHFixtureRuntime final : GHFixture::IHost
{
    UWorld* World;
    FString Map;
    FString Action;
    FString Folder;
    FString CameraName;
    GHFixture::FSession Session;
    TArray<FString> Script;
    TWeakObjectPtr<ACameraActor> SelectedCamera;
    FString Events;
    FGHFrameCapture Capture;
    int32 WaitFrames = 0;
    int32 Warmup = 90;
    int32 Frames = 300;
    int32 Instruction = 0;
    bool bReady = false;
    bool bRunning = false;
    bool bDone = false;

    explicit FGHFixtureRuntime(UWorld* InWorld)
        : World(InWorld), Map(FPackageName::GetShortName(World->GetOutermost()->GetName())),
          Action(Argument(TEXT("GHAction="))), Session(TCHAR_TO_UTF8(*Map))
    {
    }

    APlayerController* Controller() const { return World->GetFirstPlayerController(); }
    APawn* Pawn() const { return Controller() ? Controller()->GetPawn() : nullptr; }
    FString File(const TCHAR* Name) const { return FPaths::Combine(Folder, Name); }

    GHFixture::FPose GetPose() const override
    {
        const FVector P = Pawn()->GetActorLocation();
        const FRotator R = Controller()->GetControlRotation();
        return {P.X, P.Y, P.Z, R.Pitch, R.Yaw};
    }

    bool MoveTo(const GHFixture::FPose& Pose) override
    {
        if (!Pawn()) return false;
        const FVector Location(Pose.X, Pose.Y, Pose.Z);
        const FRotator View(Pose.Pitch, Pose.Yaw, 0);
        if (!Pawn()->SetActorLocationAndRotation(Location, View, false, nullptr, ETeleportType::TeleportPhysics))
            return false;
        if (UPawnMovementComponent* Move = Pawn()->GetMovementComponent()) Move->StopMovementImmediately();
        Controller()->SetControlRotation(View);
        return true;
    }

    bool FindPoint(const std::string& Name, GHFixture::FPose& Out) const override
    {
        ATargetPoint* Point = FindMarker<ATargetPoint>(World, TEXT("GH_Point"), UTF8_TO_TCHAR(Name.c_str()));
        if (!Point) return false;
        const FVector P = Point->GetActorLocation();
        const FRotator R = Point->GetActorRotation();
        Out = {P.X, P.Y, P.Z, R.Pitch, R.Yaw};
        return true;
    }

    bool SpawnProxy(const std::string& Type, const GHFixture::FPose& Pose) override
    {
        const bool bDrone = Type == "WardenDrone";
        UStaticMesh* Mesh = LoadObject<UStaticMesh>(nullptr, bDrone ?
            TEXT("/Engine/BasicShapes/Sphere.Sphere") : TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
        if (!Mesh) return false;
        FActorSpawnParameters Params;
        Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
        AStaticMeshActor* Target = World->SpawnActor<AStaticMeshActor>(
            FVector(Pose.X, Pose.Y, Pose.Z), FRotator::ZeroRotator, Params);
        if (!Target) return false;
        UStaticMeshComponent* Body = Target->GetStaticMeshComponent();
        Body->SetMobility(EComponentMobility::Movable);
        if (!Body->SetStaticMesh(Mesh))
        {
            Target->Destroy();
            return false;
        }
        Target->SetActorScale3D(bDrone ? FVector(1.2, 1.2, .65) : FVector(.8, .8, 1.4));
        Body->SetCollisionProfileName(TEXT("BlockAllDynamic"));
        Target->Tags.Add(ProxyTag);
        Target->Tags.Add(FName(UTF8_TO_TCHAR(Type.c_str())));
        return true;
    }

    bool TraceProxy() const override
    {
        const FVector Origin = Pawn()->GetActorLocation();
        const FVector End = Origin + Controller()->GetControlRotation().Vector() * 10000.0;
        FCollisionQueryParams Params(SCENE_QUERY_STAT(GHTestFire), false, Pawn());
        FHitResult Hit;
        return World->LineTraceSingleByChannel(Hit, Origin, End, ECC_Visibility, Params)
            && Hit.GetActor() && Hit.GetActor()->ActorHasTag(ProxyTag);
    }

    bool WriteSlot(const std::string& Data) const override
    {
        return SaveText(File(TEXT("slot.txt")), UTF8_TO_TCHAR(Data.c_str()));
    }

    bool ReadSlot(std::string& Data) const override
    {
        FString Content;
        if (!FFileHelper::LoadFileToString(Content, *File(TEXT("slot.txt")))) return false;
        Data = TCHAR_TO_UTF8(*Content);
        return true;
    }

    bool WriteDump(const std::string& Data) const override
    {
        return SaveText(File(TEXT("state.json")), UTF8_TO_TCHAR(Data.c_str()));
    }

    bool Execute(const FString& Line)
    {
        std::string Error;
        if (!Pawn() || !Session.Execute(*this, TCHAR_TO_UTF8(*Line), Error))
        {
            UE_LOG(LogHarborFixture, Warning, TEXT("%s rejected: %s"), *Line, UTF8_TO_TCHAR(Error.c_str()));
            return false;
        }
        UE_LOG(LogHarborFixture, Display, TEXT("Accepted: %s"), *Line);
        return true;
    }

    void Fail(const TCHAR* Message)
    {
        bDone = true;
        if (!Folder.IsEmpty())
        {
            SaveText(File(TEXT("failure.txt")), Message);
            if (!Events.IsEmpty()) SaveText(File(TEXT("events.jsonl")), Events);
        }
        UE_LOG(LogHarborFixture, Error, TEXT("%s"), Message);
        FPlatformMisc::RequestExitWithStatus(false, 1, TEXT("Glass Harbor fixture failed"));
    }

    void Finish()
    {
        FString Marker = Map + TEXT(" ") + Action;
        if (!CameraName.IsEmpty()) Marker += TEXT(" ") + CameraName;
        if (!Execute(TEXT("gh dump")) || !SaveText(File(TEXT("complete.txt")), Marker))
            return Fail(TEXT("Could not save run results"));
        bDone = true;
        UE_LOG(LogHarborFixture, Display, TEXT("Completed %s %s in %s"), *Map, *Action, *Folder);
        FPlatformMisc::RequestExit(false);
    }

    void Start()
    {
        FGuid RunId;
        if (!FGuid::ParseExact(Argument(TEXT("GHRunId=")), EGuidFormats::Digits, RunId))
            return Fail(TEXT("Missing or invalid GHRunId"));
        Folder = FPaths::ConvertRelativePathToFull(FPaths::Combine(
            FPaths::ProjectSavedDir(), TEXT("HarborTests"), RunId.ToString(EGuidFormats::Digits).ToLower()));
        if (!World->GetOutermost()->GetName().StartsWith(TEXT("/Game/GH_TestMaps/")) ||
            Map != Argument(TEXT("GHMap="))) return Fail(TEXT("Unexpected map"));
        if (Action != TEXT("play") && Action != TEXT("run") && Action != TEXT("shot") && Action != TEXT("perf"))
            return Fail(TEXT("Invalid GHAction"));
        if (!FFileHelper::LoadFileToStringArray(Script, *File(TEXT("commands.txt"))))
            return Fail(TEXT("Unable to read command file"));
        Script.RemoveAll([](const FString& Line) { return Line.TrimStartAndEnd().IsEmpty(); });
        FParse::Value(FCommandLine::Get(), TEXT("GHWarmup="), Warmup);
        FParse::Value(FCommandLine::Get(), TEXT("GHFrames="), Frames);
        if (Warmup < 1 || Warmup > 36000 || Frames < 1 || Frames > 36000)
            return Fail(TEXT("Frame window outside supported range"));
        UE_LOG(LogHarborFixture, Display, TEXT("Fixture %s, output %s"), *Map, *Folder);
    }

    void Step()
    {
        if (bDone) return;
        if (!Pawn())
        {
            if (++WaitFrames > 600) Fail(TEXT("No possessed test pawn"));
            return;
        }
        if (!bReady)
        {
            if (Instruction < Script.Num())
            {
                if (!Execute(Script[Instruction++])) return Fail(TEXT("Script command failed"));
                Events += UTF8_TO_TCHAR(Session.Snapshot(*this).c_str());
                Events += TEXT("\n");
                return;
            }
            if (!SaveText(File(TEXT("events.jsonl")), Events)) return Fail(TEXT("Unable to record events"));
            bReady = true;
            if (Action == TEXT("run")) return Finish();
            if (Action == TEXT("play"))
            {
                if (!WriteDump(Session.Snapshot(*this))) Fail(TEXT("Could not save starting state"));
                return;
            }
            CameraName = Argument(TEXT("GHCamera="));
            ACameraActor* Camera = FindMarker<ACameraActor>(World, TEXT("GH_Camera"), CameraName);
            if (!Camera) return Fail(TEXT("Unknown camera marker"));
            SelectedCamera = Camera;
            // ADefaultPawn has a visible sphere when viewed from a separate camera.
            Pawn()->SetActorHiddenInGame(true);
            Controller()->SetViewTarget(Camera);
            return;
        }
        if (Action == TEXT("play")) return;
        if (Warmup > 0)
        {
            --Warmup;
            return;
        }
        if (!SelectedCamera.IsValid() || Controller()->GetViewTarget() != SelectedCamera.Get())
            return Fail(TEXT("The requested camera is not active"));
        if (!bRunning)
        {
            bRunning = true;
            if (Action == TEXT("shot"))
                FScreenshotRequest::RequestScreenshot(File(TEXT("viewport.png")), false, false, false);
            else Capture.Start(Frames);
            return;
        }
        if (Action == TEXT("shot"))
        {
            if (FScreenshotRequest::IsScreenshotRequested()) return;
            if (IFileManager::Get().FileSize(*File(TEXT("viewport.png"))) <= 0)
                return Fail(TEXT("Screenshot request did not write a PNG"));
            Finish();
        }
        else if (Capture.Sample())
        {
            if (!Capture.Save(File(TEXT("frames.csv")))) return Fail(TEXT("Could not write frame samples"));
            Finish();
        }
    }
};

AGHFixtureGameMode::AGHFixtureGameMode()
{
    DefaultPawnClass = ADefaultPawn::StaticClass();
    PrimaryActorTick.bCanEverTick = true;
    PrimaryActorTick.bStartWithTickEnabled = true;
}

void AGHFixtureGameMode::BeginPlay()
{
    Super::BeginPlay();
    // Never close an interactive editor or PIE session from this fixture.
    if (GetWorld()->WorldType == EWorldType::Game && FParse::Param(FCommandLine::Get(), TEXT("game")))
    {
        Runtime = MakeShared<FGHFixtureRuntime>(GetWorld());
        Runtime->Start();
    }
}

void AGHFixtureGameMode::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    if (Runtime) Runtime->Step();
}

void AGHFixtureGameMode::RunCommand(const FString& Line)
{
    if (Runtime && Runtime->bReady && Runtime->Action == TEXT("play")) Runtime->Execute(Line);
    else UE_LOG(LogHarborFixture, Warning, TEXT("Start an interactive fixture with harbor.py play"));
}
