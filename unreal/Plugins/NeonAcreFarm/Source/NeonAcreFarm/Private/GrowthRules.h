#pragma once

namespace NeonGrowth
{
    // Indices match ENeonCrop. A farm day lasts five real minutes.
    constexpr int Hours[] = {0, 5, 7, 9, 12, 10, 12, 14, 16};

    constexpr int GrowthHours(unsigned Crop)
    {
        return Crop < sizeof(Hours) / sizeof(Hours[0]) ? Hours[Crop] : 0;
    }

    constexpr double Duration(int GrowthHours, bool Watered, bool Enriched)
    {
        return GrowthHours * (300.0 / 24.0) * (Watered ? 1.0 : 2.0) * (Enriched ? 0.8 : 1.0);
    }

    constexpr double WateredDeadline(double Now, double Deadline)
    {
        return Now + (Deadline - Now) * 0.5;
    }
}
