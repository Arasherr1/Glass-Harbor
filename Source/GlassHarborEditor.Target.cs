using UnrealBuildTool;

public class GlassHarborEditorTarget : TargetRules
{
    public GlassHarborEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("GlassHarbor");
        ExtraModuleNames.Add("GlassHarborTests");
    }
}
