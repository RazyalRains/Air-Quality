export type RiskLevel = "low" | "moderate" | "high";

export interface PollutantFieldSpec {
  key: "PM10" | "SO2" | "NO2" | "CO" | "O3";
  label: string;
  unit: string;
  medianHint: string;
  min: number;
  max: number;
  step: string;
}

export const POLLUTANT_SPECS: PollutantFieldSpec[] = [
  {
    key: "PM10",
    label: "PM10 particulate matter",
    unit: "ug/m3",
    medianHint: "Ref median 85 (range 2–995)",
    min: 0,
    max: 50000,
    step: "0.1",
  },
  {
    key: "SO2",
    label: "Sulfur dioxide (SO2)",
    unit: "ug/m3",
    medianHint: "Ref median 8 (range 0.3–500)",
    min: 0,
    max: 50000,
    step: "0.1",
  },
  {
    key: "NO2",
    label: "Nitrogen dioxide (NO2)",
    unit: "ug/m3",
    medianHint: "Ref median 44 (range 1–290)",
    min: 0,
    max: 50000,
    step: "0.1",
  },
  {
    key: "CO",
    label: "Carbon monoxide (CO)",
    unit: "ug/m3",
    medianHint: "Ref median 900 (range 100–9900)",
    min: 0,
    max: 50000,
    step: "1",
  },
  {
    key: "O3",
    label: "Ground-level ozone (O3)",
    unit: "ug/m3",
    medianHint: "Ref median 46 (range 0.2–1071)",
    min: 0,
    max: 50000,
    step: "0.1",
  },
];

export interface ScenarioPreset {
  id: string;
  name: string;
  description: string;
  label: string;
  PM10: number;
  SO2: number;
  NO2: number;
  CO: number;
  O3: number;
  hour: number;
  month: number;
}

// Anchored directly to the inverse-transformed K-Means centroids in kmeans_model.joblib
export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: "cleaner",
    name: "Cleaner ozone afternoon",
    description: "Cluster 1 centroid: low combustion markers, active daytime ozone",
    label: "Clean Afternoon Sample",
    PM10: 61,
    SO2: 7,
    NO2: 30,
    CO: 630,
    O3: 78,
    hour: 14,
    month: 6,
  },
  {
    id: "traffic",
    name: "Elevated traffic haze",
    description: "Cluster 0 centroid: rush-hour NO2 and CO buildup with moderate PM10",
    label: "Evening Traffic Corridor",
    PM10: 152,
    SO2: 21,
    NO2: 74,
    CO: 1640,
    O3: 30,
    hour: 19,
    month: 11,
  },
  {
    id: "combustion",
    name: "Severe combustion episode",
    description: "Cluster 2 centroid: heavy winter particulate, SO2, and CO load",
    label: "Winter Inversion Peak",
    PM10: 244,
    SO2: 70,
    NO2: 106,
    CO: 3580,
    O3: 22,
    hour: 22,
    month: 1,
  },
];

export const CLUSTER_DESCRIPTIONS: Record<number, string> = {
  0: "Moderate-high PM10 (~152 ug/m3), elevated NO2 (~74) and CO (~1638), with suppressed O3 (~30) typical of urban traffic and stagnant air.",
  1: "Lower PM10 (~61 ug/m3), SO2 (~7), NO2 (~30), and CO (~629) paired with higher ambient O3 (~78).",
  2: "Heavy PM10 (~244 ug/m3), SO2 (~70), NO2 (~106), and CO (~3580) with strongly titrated O3 (~22).",
};

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
