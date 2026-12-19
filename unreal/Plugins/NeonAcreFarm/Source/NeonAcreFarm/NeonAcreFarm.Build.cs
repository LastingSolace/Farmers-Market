using UnrealBuildTool;

public class NeonAcreFarm : ModuleRules
{
    public NeonAcreFarm(ReadOnlyTargetRules Target) : base(Target)
    {
        PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine" });
    }
}
