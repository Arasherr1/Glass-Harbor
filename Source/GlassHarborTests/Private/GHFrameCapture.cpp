#include "GHFrameCapture.h"

#include "HAL/PlatformTime.h"
#include "Misc/FileHelper.h"
#include "RHI.h"
#include "DynamicRHI.h"
#include "RenderCore.h"
#if __has_include("RHIStats.h")
#include "RHIStats.h"
#endif
#if __has_include("RenderTimer.h")
#include "RenderTimer.h"
#endif
#include <type_traits>

namespace
{
// Some RHI configurations expose a per-GPU array, others a scalar.
template<class T>
int32 PrimaryDrawCalls(const T& Value)
{
    if constexpr (std::is_arithmetic_v<T>)
    {
        return static_cast<int32>(Value);
    }
    else
    {
        return static_cast<int32>(Value[0]);
    }
}
}

void FGHFrameCapture::Start(int32 Frames)
{
    Samples.Reset(Frames);
    Count = Frames;
    Previous = FPlatformTime::Seconds();
}

bool FGHFrameCapture::Sample()
{
    const double Now = FPlatformTime::Seconds();
    const double CycleMs = FPlatformTime::GetSecondsPerCycle() * 1000.0;
    const int32 DrawCalls = PrimaryDrawCalls(GNumDrawCallsRHI);
    Samples.Add(FSample{(Now - Previous) * 1000.0, DrawCalls, GGameThreadTime * CycleMs,
                        GRenderThreadTime * CycleMs, RHIGetGPUFrameCycles(0) * CycleMs});
    Previous = Now;
    return Samples.Num() == Count;
}

bool FGHFrameCapture::Save(const FString& Filename) const
{
    FString Data = TEXT("frame_ms,draw_calls,game_ms,render_ms,gpu_ms\n");
    for (const FSample& S : Samples)
    {
        Data += FString::Printf(TEXT("%.6f,%d,%.6f,%.6f,%.6f\n"),
                                S.FrameMs, S.DrawCalls, S.GameMs, S.RenderMs, S.GpuMs);
    }
    return FFileHelper::SaveStringToFile(Data, *Filename, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
}
