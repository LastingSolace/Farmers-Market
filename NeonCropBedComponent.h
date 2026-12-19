#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "NeonCropBedComponent.generated.h"

UENUM(BlueprintType)
enum class ENeonCrop : uint8
{
    Empty, Wheat, Carrots, Tomatoes, Cotton, Apples, Oranges, Pears, Figs
};

USTRUCT(BlueprintType)
struct FNeonBedState
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadOnly, Category="Farm")
    ENeonCrop Crop = ENeonCrop::Empty;

    UPROPERTY(BlueprintReadOnly, Category="Farm")
    bool bTilled = false;

    UPROPERTY(BlueprintReadOnly, Category="Farm")
    bool bWatered = false;

    UPROPERTY(BlueprintReadOnly, Category="Farm")
    double ReadyAt = 0.0;
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE(FNeonBedChanged);

UCLASS(ClassGroup=(NeonAcre), meta=(BlueprintSpawnableComponent))
class NEONACREFARM_API UNeonCropBedComponent : public UActorComponent
{
    GENERATED_BODY()

public:
    UNeonCropBedComponent();
    void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

    UPROPERTY(ReplicatedUsing=OnRep_Bed, BlueprintReadOnly, Category="Farm")
    FNeonBedState Bed;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category="Farm")
    bool bOrchard = false;

    UPROPERTY(BlueprintAssignable, Category="Farm")
    FNeonBedChanged OnBedChanged;

    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly, Category="Farm")
    bool Till();

    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly, Category="Farm")
    bool Plant(ENeonCrop Crop, bool bSprinkler, bool bEnrichedSoil);

    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly, Category="Farm")
    bool Water();

    UFUNCTION(BlueprintCallable, BlueprintAuthorityOnly, Category="Farm")
    bool Harvest(bool bSprinkler, bool bEnrichedSoil, ENeonCrop& Crop, int32& Units);

    UFUNCTION(BlueprintPure, Category="Farm")
    bool IsRipe() const;

private:
    UFUNCTION()
    void OnRep_Bed();

    void StartGrowth(bool bSprinkler, bool bEnrichedSoil);
    double FarmTime() const;
};
