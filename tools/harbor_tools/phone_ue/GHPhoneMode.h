#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "GameFramework/GameModeBase.h"
#include "GHPhoneMode.generated.h"

class UCameraComponent;
struct FGHCourseData;

/** Compiled only in an isolated phone validation project. */
UCLASS(NotBlueprintable)
class GLASSHARBOR_API AGHCoursePawn final : public ACharacter
{
    GENERATED_BODY()

public:
    AGHCoursePawn();

    UPROPERTY(VisibleAnywhere)
    TObjectPtr<UCameraComponent> Eyes;
};

UCLASS(NotBlueprintable)
class GLASSHARBOR_API AGHPhoneMode final : public AGameModeBase
{
    GENERATED_BODY()

public:
    AGHPhoneMode();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;

private:
    TSharedPtr<FGHCourseData> Course;
};
