using UnrealBuildTool;

public class GlassHarborTarget : TargetRules
{
    public GlassHarborTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("GlassHarbor");
    }
}
