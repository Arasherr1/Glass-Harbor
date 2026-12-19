#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GHFixtureGameMode.generated.h"

struct FGHFixtureRuntime;

/** Only selected by the tool's explicit map URL in an uncooked editor session. */
UCLASS(Transient, NotBlueprintable)
class GLASSHARBORTESTS_API AGHFixtureGameMode final : public AGameModeBase
{
    GENERATED_BODY()

public:
    AGHFixtureGameMode();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    void RunCommand(const FString& Line);

private:
    TSharedPtr<FGHFixtureRuntime> Runtime;
};
