#pragma once

#include "CoreMinimal.h"

/** Buffer the entire sample window. Avoid formatting or writing during timing. */
class FGHFrameCapture
{
public:
    void Start(int32 Frames);
    bool Sample();
    bool Save(const FString& Filename) const;

private:
    struct FSample
    {
        double FrameMs;
        int32 DrawCalls;
        double GameMs;
        double RenderMs;
        double GpuMs;
    };
    TArray<FSample> Samples;
    double Previous = 0;
    int32 Count = 0;
};
