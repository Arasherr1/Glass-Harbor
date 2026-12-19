#include "GHPhoneMode.h"

#include "Camera/CameraComponent.h"
#include "CollisionQueryParams.h"
#include "Components/CapsuleComponent.h"
#include "Engine/Engine.h"
#include "Engine/HitResult.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/TargetPoint.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "HAL/PlatformTime.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/App.h"
#include "Phone/GHPhoneWire.h"
#include "ShaderPipelineCache.h"

// Some Shipping RHIs compile out frame counters. Never put an estimate in a trace.
#if STATS
#include "RHI.h"
#if __has_include("RHIStats.h")
#include "RHIStats.h"
#endif
#include <type_traits>
#endif

namespace
{
using namespace GHPhone;

#if STATS
template<typename T>
int ReadDraws(const T& Value)
{
    if constexpr (std::is_arithmetic_v<T>) return static_cast<int>(Value);
    else return static_cast<int>(Value[0]);
}
#endif

void DesktopControls(APlayerController& PC, Controls& Keys, float Dt)
{
    Keys[Input::version] = 1;
    Keys[Input::fov] = 90;
    int32 Width = 0;
    int32 Height = 0;
    PC.GetViewportSize(Width, Height);
    Keys[Input::viewWidth] = static_cast<float>(Width);
    Keys[Input::viewHeight] = static_cast<float>(Height);
    Keys[Input::moveX] = (PC.IsInputKeyDown(EKeys::D) ? 1.f : 0.f) -
        (PC.IsInputKeyDown(EKeys::A) ? 1.f : 0.f) + PC.GetInputAnalogKeyState(EKeys::Gamepad_LeftX);
    Keys[Input::moveY] = (PC.IsInputKeyDown(EKeys::W) ? 1.f : 0.f) -
        (PC.IsInputKeyDown(EKeys::S) ? 1.f : 0.f) + PC.GetInputAnalogKeyState(EKeys::Gamepad_LeftY);
    float DX = 0, DY = 0;
    PC.GetInputMouseDelta(DX, DY);
    Keys[Input::lookX] = DX * .0015f + PC.GetInputAnalogKeyState(EKeys::Gamepad_RightX) * Dt;
    Keys[Input::lookY] = -DY * .0015f + PC.GetInputAnalogKeyState(EKeys::Gamepad_RightY) * Dt;
    const auto Held = [&PC](const FKey& Key, const FKey& Pad)
    {
        return PC.IsInputKeyDown(Key) || PC.IsInputKeyDown(Pad) ? 1.f : 0.f;
    };
    const auto Hit = [&PC](const FKey& Key, const FKey& Pad)
    {
        return PC.WasInputKeyJustPressed(Key) || PC.WasInputKeyJustPressed(Pad) ? 1.f : 0.f;
    };
    Keys[Input::jump] = Hit(EKeys::SpaceBar, EKeys::Gamepad_FaceButton_Bottom);
    Keys[Input::fire] = Held(EKeys::LeftMouseButton, EKeys::Gamepad_RightTrigger);
    Keys[Input::aim] = Held(EKeys::RightMouseButton, EKeys::Gamepad_LeftTrigger);
    Keys[Input::interact] = Hit(EKeys::E, EKeys::Gamepad_FaceButton_Left);
    Keys[Input::sprint] = Held(EKeys::LeftShift, EKeys::Gamepad_LeftThumbstick);
    Keys[Input::crouch] = Held(EKeys::C, EKeys::Gamepad_FaceButton_Right);
    Keys[Input::reload] = Hit(EKeys::R, EKeys::Gamepad_FaceButton_Top);
    Keys[Input::scan] = Held(EKeys::Q, EKeys::Gamepad_LeftShoulder);
    int Number = 1;
    for (const FKey& Key : {EKeys::One, EKeys::Two, EKeys::Three, EKeys::Four})
    {
        if (PC.WasInputKeyJustPressed(Key))
        {
            Keys[Input::answer] = static_cast<float>(Number);
            Keys[Keys[Input::scan] ? Input::hack : Input::weapon] = static_cast<float>(Number);
        }
        ++Number;
    }
}

float TargetDistance(UWorld& World, const AGHCoursePawn& Pawn, const APlayerController& PC,
                     const AActor* Camera, float Assist)
{
    if (!Camera) return 0;
    const FVector Eye = Pawn.Eyes->GetComponentLocation();
    const FVector Forward = PC.GetControlRotation().Vector();
    const FVector Center = Camera->GetActorLocation();
    const FCollisionQueryParams Query(SCENE_QUERY_STAT(GHCourseTrace), false, &Pawn);
    FHitResult Hit;
    if (World.LineTraceSingleByChannel(Hit, Eye, Eye + Forward * 9000, ECC_Visibility, Query)
        && Hit.GetActor() == Camera) return static_cast<float>(Hit.Distance);
    const float Angle = FMath::DegreesToRadians(FMath::Clamp(Assist, 0.f, 1.f) * 4.f);
    if (Assist > 0 && FVector::DotProduct(Forward, (Center - Eye).GetSafeNormal()) >= FMath::Cos(Angle)
        && World.LineTraceSingleByChannel(Hit, Eye, Center, ECC_Visibility, Query)
        && Hit.GetActor() == Camera) return static_cast<float>(Hit.Distance);
    return 0;
}
} // namespace

struct FGHCourseData
{
    GHPhone::Run Game;
    GHPhone::Connection Wire;
    GHPhone::Warmup Loading;
    TArray<TWeakObjectPtr<AStaticMeshActor>> Details;
    TWeakObjectPtr<AStaticMeshActor> Camera;
    TWeakObjectPtr<AStaticMeshActor> Tide;
    FVector Broker = FVector::ZeroVector;
    FVector Return = FVector::ZeroVector;
    double Previous = 0;
    float LastScale = -1;
    float ReorderTime = 0;
    bool Phone = false;
    bool Paused = false;
    bool High = false;
};

AGHCoursePawn::AGHCoursePawn()
{
    GetCapsuleComponent()->InitCapsuleSize(34.f, 92.f);
    bUseControllerRotationYaw = true;
    Eyes = CreateDefaultSubobject<UCameraComponent>(TEXT("CourseEyes"));
    Eyes->SetupAttachment(GetCapsuleComponent());
    Eyes->SetRelativeLocation(FVector(0, 0, 66));
    Eyes->bUsePawnControlRotation = true;
    GetCharacterMovement()->GetNavAgentPropertiesRef().bCanCrouch = true;
    GetCharacterMovement()->MaxWalkSpeedCrouched = 200.f;
    JumpMaxCount = 2;
}

AGHPhoneMode::AGHPhoneMode()
{
    DefaultPawnClass = AGHCoursePawn::StaticClass();
    PrimaryActorTick.bCanEverTick = true;
    PrimaryActorTick.bStartWithTickEnabled = true;
    PrimaryActorTick.bTickEvenWhenPaused = true;
}

void AGHPhoneMode::BeginPlay()
{
    Super::BeginPlay();
    Course = MakeShared<FGHCourseData>();
    for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It)
    {
        if (It->ActorHasTag(TEXT("GH_Detail"))) Course->Details.Add(*It);
        if (It->ActorHasTag(TEXT("GH_Tide"))) Course->Tide = *It;
        if (It->ActorHasTag(TEXT("GH_CameraTarget"))) Course->Camera = *It;
    }
    for (TActorIterator<ATargetPoint> It(GetWorld()); It; ++It)
    {
        if (It->ActorHasTag(TEXT("Broker"))) Course->Broker = It->GetActorLocation();
        if (It->ActorHasTag(TEXT("Return"))) Course->Return = It->GetActorLocation();
    }
    Course->Previous = FPlatformTime::Seconds();
}

void AGHPhoneMode::Tick(float DeltaSeconds)
{
    using namespace GHPhone;
    Super::Tick(DeltaSeconds);
    UWorld* World = GetWorld();
    APlayerController* PC = World ? World->GetFirstPlayerController() : nullptr;
    AGHCoursePawn* Pawn = PC ? Cast<AGHCoursePawn>(PC->GetPawn()) : nullptr;
    if (!Pawn || !Course) return;

    FGHCourseData& D = *Course;
    Run& Game = D.Game;
    const double Now = FPlatformTime::Seconds();
    const double Elapsed = 1000.0 * (Now - D.Previous);
    D.Previous = Now;

    const bool FromPhone = D.Wire.Read();
    Controls& Keys = D.Wire.Keys;
    if (FromPhone)
    {
        int32 Width = 0, Height = 0;
        PC->GetViewportSize(Width, Height);
        if (Width > 0 && Height > 0)
        {
            Keys[Input::viewWidth] = static_cast<float>(Width);
            Keys[Input::viewHeight] = static_cast<float>(Height);
        }
    }
    if (FromPhone && !D.Phone)
    {
        D.Phone = true;
        PC->SetVirtualJoystickVisibility(false);
        if (GEngine) GEngine->SetMaxFPS(30.f);
    }
    if (!FromPhone)
    {
        if (D.Phone) return;
        DesktopControls(*PC, Keys, DeltaSeconds);
    }
    const bool ShouldPause = Keys[Input::paused] != 0;
    if (ShouldPause != D.Paused)
    {
        if (ShouldPause) Pawn->GetCharacterMovement()->StopMovementImmediately();
        UGameplayStatics::SetGamePaused(World, ShouldPause);
        D.Paused = ShouldPause;
    }

    const FVector Position = Pawn->GetActorLocation();
    WorldSample Sample;
    // Idle is a scheduling hint only. Always record full, unadjusted frame intervals.
    const double IdleMs = FApp::GetIdleTime() * 1000.;
    if (IdleMs > 0. && IdleMs < Elapsed) Sample.WorkMs = Elapsed - IdleMs;
    Sample.AtCounter = FVector::Dist2D(Position, D.Broker) < 320;
    Sample.AtReturn = FVector::Dist2D(Position, D.Return) < 240;
    Sample.Distance = TargetDistance(*World, *Pawn, *PC, D.Camera.Get(), Keys[Input::assist]);
#if STATS
    Sample.DrawCalls = ReadDraws(GNumDrawCallsRHI);
#endif
    const Run Before = Game;
    const bool Loading = D.Phone && !D.Loading.Done;
    Game.Tick(Keys, &D.Wire.Restore, Sample, Loading ? 0.0 : Elapsed);
    if (ShouldPause) return;

    Snapshot& S = Game.State;
    if (Game.Warp)
    {
        const FVector Destination(S[Saved::x], S[Saved::y], S[Saved::z]);
        if (!Pawn->TeleportTo(Destination, FRotator(0, S[Saved::yaw], 0)))
        {
            Game = Before;
            Game.Warp = false;
            Game.WasPaused = false;
            Game.ResetInputs();
            Game.Hud = {};
            Game.Tier.Report(Game.Hud, Keys[Input::viewWidth], Keys[Input::viewHeight]);
            Game.Hud[Frame::restored] = -1;
            Game.Hud[Frame::checkpoint] = 0;
            Game.Notify(Notice::RestoreRejected);
        }
        Pawn->GetCharacterMovement()->StopMovementImmediately();
    }

    const FRotator View(S[Saved::pitch], S[Saved::yaw], 0);
    PC->SetControlRotation(View);
    Pawn->Eyes->SetFieldOfView(Game.Zoom ? 43.f : Keys[Input::aim] ? 65.f :
                              FMath::Clamp(Keys[Input::fov], 70.f, 110.f));
    if (Game.Running(Keys))
    {
        const FVector Forward = FRotator(0, View.Yaw, 0).Vector();
        Pawn->GetCharacterMovement()->MaxWalkSpeed = Keys[Input::sprint] ? 600.f : 350.f;
        Pawn->AddMovementInput(Forward, Keys[Input::moveY]);
        Pawn->AddMovementInput(FVector::CrossProduct(FVector::UpVector, Forward), Keys[Input::moveX]);
        if (Keys[Input::crouch]) Pawn->Crouch();
        else Pawn->UnCrouch();
        if (Game.Jump) Pawn->Jump();
        else Pawn->StopJumping();
    }
    else Pawn->GetCharacterMovement()->StopMovementImmediately();

    const FVector End = Pawn->GetActorLocation();
    S[Saved::x] = static_cast<float>(End.X);
    S[Saved::y] = static_cast<float>(End.Y);
    S[Saved::z] = static_cast<float>(End.Z);
    if (Loading)
    {
        D.Loading.Update(Game.Hud, FShaderPipelineCache::NumPrecompilesRemaining());
        if (D.Loading.Done) Game.Notify(Notice::Ready);
    }
    const float Phase = Game.Hud[Frame::warmPhase];
    const bool High = Phase == 1 || (Phase != 2 && S[Saved::tideTime] < 360);
    if (D.Tide.IsValid() && High != D.High)
    {
        D.High = High;
        D.Tide->SetActorLocation(FVector(0, 1050, High ? -55 : -195));
    }
    if (!D.Phone) return;
    const float Scale = Game.Hud[Frame::scale];
    if (!FMath::IsNearlyEqual(D.LastScale, Scale) && Scale > 0)
    {
        D.LastScale = Scale;
        if (IConsoleVariable* Percent = IConsoleManager::Get().FindConsoleVariable(TEXT("r.ScreenPercentage")))
            Percent->Set(Scale, ECVF_SetByGameSetting);
    }
    D.ReorderTime -= DeltaSeconds;
    if (D.ReorderTime <= 0)
    {
        D.ReorderTime = .5f;
        D.Details.RemoveAll([](const auto& Item) { return !Item.IsValid(); });
        D.Details.Sort([&End](const auto& A, const auto& B)
        {
            return FVector::DistSquared(A->GetActorLocation(), End) < FVector::DistSquared(B->GetActorLocation(), End);
        });
        const int32 FullCount = static_cast<int32>(Game.Hud[Frame::fullCrowd]);
        for (int32 Index = 0; Index < D.Details.Num(); ++Index)
            D.Details[Index]->SetActorHiddenInGame(Index >= FullCount);
    }
    D.Wire.Send(Game);
}
