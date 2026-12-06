import type { Assessment } from "./api";
import type { RiskLevel } from "./presets";

export interface GuidanceQuote {
  text: string;
  author: string;
}

export interface GuidanceAdvice {
  category: string;
  title: string;
  detail: string;
}

export interface AssessmentGuidance {
  quote: GuidanceQuote;
  advices: GuidanceAdvice[];
}

const QUOTES_BY_RISK: Record<RiskLevel, GuidanceQuote[]> = {
  low: [
    {
      text: "Live in the sunshine, swim the sea, drink the wild air.",
      author: "Ralph Waldo Emerson",
    },
    {
      text: "The sky is the daily bread of the eyes.",
      author: "Ralph Waldo Emerson",
    },
    {
      text: "In every walk with nature one receives far more than he seeks.",
      author: "John Muir",
    },
  ],
  moderate: [
    {
      text: "Adopt the pace of nature: her secret is patience.",
      author: "Ralph Waldo Emerson",
    },
    {
      text: "Nature does not hurry, yet everything is accomplished.",
      author: "Lao Tzu",
    },
    {
      text: "Take care of your body. It is the only place you have to live.",
      author: "Jim Rohn",
    },
  ],
  high: [
    {
      text: "Take rest; a field that has rested gives a bountiful crop.",
      author: "Ovid",
    },
    {
      text: "The greatest wealth is health.",
      author: "Virgil",
    },
    {
      text: "Prevention is better than cure.",
      author: "Desiderius Erasmus",
    },
  ],
};

function getOutdoorTimingAdvice(assessment: Assessment): GuidanceAdvice {
  const best = assessment.recommendedWindows[0];
  const bestWindowText = best
    ? `Best window today is ${best.start} to ${best.end} (${Math.round(best.risk * 100)}% high-risk probability).`
    : "Check the 24-hour curve below to pick the calmest hour.";

  if (assessment.riskLevel === "low") {
    return {
      category: "Outdoor timing",
      title: "Clear for brisk walks and outdoor training",
      detail: `Conditions look favorable right now. ${bestWindowText}`,
    };
  }

  if (assessment.riskLevel === "moderate") {
    return {
      category: "Outdoor timing",
      title: "Keep exertion moderate outside peak hours",
      detail: `If you have asthma, heart sensitivity, or are exercising hard, shift plans into cleaner hours. ${bestWindowText}`,
    };
  }

  return {
    category: "Outdoor timing",
    title: "Move workouts indoors and trim prolonged trips",
    detail: `Estimated particulate burden is elevated. Delay non-essential outdoor exertion toward calmer hours. ${bestWindowText}`,
  };
}

function getIndoorAdvice(assessment: Assessment): GuidanceAdvice {
  if (assessment.riskLevel === "low") {
    return {
      category: "Indoor air",
      title: "Open windows for natural cross-ventilation",
      detail:
        "Ambient pollutants are low enough to flush stale indoor air and refresh rooms without heavy filtration.",
    };
  }

  if (assessment.riskLevel === "moderate") {
    if (assessment.pollutionCluster === 0) {
      return {
        category: "Indoor air",
        title: "Ventilate away from street traffic",
        detail:
          "Readings match an urban traffic profile. Favor back-courtyard windows and run kitchen exhausts while cooking.",
      };
    }
    return {
      category: "Indoor air",
      title: "Keep traffic-facing windows closed during peaks",
      detail:
        "Use recirculated indoor air or a room purifier during busy hours, then air out during your lowest-risk window.",
    };
  }

  return {
    category: "Indoor air",
    title: "Seal drafts, filter indoors, and mask outdoors",
    detail:
      "Keep windows shut, run a HEPA purifier if available, and wear a well-fitted N95 or FFP2 mask for unavoidable time outside.",
  };
}

function getPollutantWatchAdvice(assessment: Assessment): GuidanceAdvice {
  const candidates = [
    {
      name: "PM10",
      ratio: assessment.pm10 / 100,
      value: `${assessment.pm10} ug/m3`,
      note: "Coarse dust and road particles are elevated, which can irritate airways during deep breathing.",
    },
    {
      name: "NO2",
      ratio: assessment.no2 / 50,
      value: `${assessment.no2} ug/m3`,
      note: "Nitrogen dioxide points to traffic exhaust; choose routes a block back from arterial roads.",
    },
    {
      name: "O3",
      ratio: assessment.o3 / 70,
      value: `${assessment.o3} ug/m3`,
      note: "Ground-level ozone peaks in sunlight and can trigger throat tightness during afternoon exercise.",
    },
    {
      name: "CO",
      ratio: assessment.co / 1200,
      value: `${assessment.co} ug/m3`,
      note: "Elevated carbon monoxide reflects stagnant combustion air; avoid idling garages and tunnels.",
    },
    {
      name: "SO2",
      ratio: assessment.so2 / 25,
      value: `${assessment.so2} ug/m3`,
      note: "Sulfur dioxide is above baseline, often tied to fuel combustion or industrial plumes.",
    },
  ];

  const top = candidates.sort((a, b) => b.ratio - a.ratio)[0];

  if (top.ratio < 1) {
    return {
      category: "Pollutant watch",
      title: "All five companion gases sit within calm bounds",
      detail: `PM10 (${assessment.pm10} ug/m3), NO2 (${assessment.no2} ug/m3), and O3 (${assessment.o3} ug/m3) remain below elevation thresholds.`,
    };
  }

  return {
    category: "Pollutant watch",
    title: `${top.name} is leading today's profile (${top.value})`,
    detail: top.note,
  };
}

export function getGuidanceForAssessment(assessment: Assessment): AssessmentGuidance {
  const pool = QUOTES_BY_RISK[assessment.riskLevel];
  const index =
    Math.abs(assessment.hour + assessment.month + Math.round(assessment.pm10)) % pool.length;

  return {
    quote: pool[index],
    advices: [
      getOutdoorTimingAdvice(assessment),
      getIndoorAdvice(assessment),
      getPollutantWatchAdvice(assessment),
    ],
  };
}
