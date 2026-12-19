using UnrealBuildTool;

public class GlassHarborTests : ModuleRules
{
    public GlassHarborTests(ReadOnlyTargetRules Target) : base(Target)
    {
        if (Target.Type != TargetType.Editor || Target.Configuration == UnrealTargetConfiguration.Shipping)
        {
            throw new BuildException("GlassHarborTests is restricted to uncooked editor targets.");
        }

        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine" });
        PrivateDependencyModuleNames.AddRange(new[] { "RHI", "RenderCore" });
    }
}
