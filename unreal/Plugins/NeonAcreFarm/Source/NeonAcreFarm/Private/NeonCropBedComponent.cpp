#include "NeonCropBedComponent.h"
#include "GrowthRules.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "GameFramework/GameStateBase.h"
#include "Modules/ModuleManager.h"
#include "Net/UnrealNetwork.h"

IMPLEMENT_MODULE(FDefaultModuleImpl, NeonAcreFarm)

UNeonCropBedComponent::UNeonCropBedComponent()
{
    SetIsReplicatedByDefault(true);
}

void UNeonCropBedComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
    Super::GetLifetimeReplicatedProps(OutLifetimeProps);
    DOREPLIFETIME(UNeonCropBedComponent, Bed);
}

double UNeonCropBedComponent::FarmTime() const
{
    const UWorld* World = GetWorld();
    if (!World) return 0.0;
    const AGameStateBase* GameState = World->GetGameState();
    return GameState ? GameState->GetServerWorldTimeSeconds() : World->GetTimeSeconds();
}

bool UNeonCropBedComponent::Till()
{
    if (!GetOwner() || !GetOwner()->HasAuthority() || Bed.bTilled || Bed.Crop != ENeonCrop::Empty) return false;
    Bed.bTilled = true;
    OnRep_Bed();
    return true;
}

bool UNeonCropBedComponent::Plant(ENeonCrop Crop, bool bSprinkler, bool bEnrichedSoil)
{
    if (!GetOwner() || !GetOwner()->HasAuthority() || !Bed.bTilled || Bed.Crop != ENeonCrop::Empty) return false;
    if (!NeonGrowth::GrowthHours(static_cast<unsigned>(Crop)) || (Crop >= ENeonCrop::Apples) != bOrchard) return false;
    Bed.Crop = Crop;
    StartGrowth(bSprinkler, bEnrichedSoil);
    OnRep_Bed();
    return true;
}

void UNeonCropBedComponent::StartGrowth(bool bSprinkler, bool bEnrichedSoil)
{
    const int Hours = NeonGrowth::GrowthHours(static_cast<unsigned>(Bed.Crop));
    Bed.bWatered = bSprinkler;
    Bed.ReadyAt = FarmTime() + NeonGrowth::Duration(Hours, bSprinkler, bEnrichedSoil);
}

bool UNeonCropBedComponent::IsRipe() const
{
    return Bed.Crop != ENeonCrop::Empty && FarmTime() >= Bed.ReadyAt;
}

bool UNeonCropBedComponent::Water()
{
    if (!GetOwner() || !GetOwner()->HasAuthority() || Bed.Crop == ENeonCrop::Empty || Bed.bWatered) return false;
    const double Now = FarmTime();
    if (Now >= Bed.ReadyAt) return false;
    Bed.ReadyAt = NeonGrowth::WateredDeadline(Now, Bed.ReadyAt);
    Bed.bWatered = true;
    OnRep_Bed();
    return true;
}

bool UNeonCropBedComponent::Harvest(bool bSprinkler, bool bEnrichedSoil, ENeonCrop& Crop, int32& Units)
{
    Crop = ENeonCrop::Empty;
    Units = 0;
    if (!GetOwner() || !GetOwner()->HasAuthority() || !IsRipe()) return false;
    Crop = Bed.Crop;
    Units = 2;
    if (bOrchard) StartGrowth(bSprinkler, bEnrichedSoil);
    else
    {
        Bed = FNeonBedState{};
        Bed.bTilled = true;
    }
    OnRep_Bed();
    return true;
}

void UNeonCropBedComponent::OnRep_Bed()
{
    OnBedChanged.Broadcast();
}
