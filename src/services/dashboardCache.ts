import { api } from './api';

let cachedDashboardData: any = null;
let inflightPromise: Promise<any> | null = null;

export function getCachedDashboard(): any {
  return cachedDashboardData;
}

export function clearDashboardCache(): void {
  cachedDashboardData = null;
  inflightPromise = null;
}

export async function fetchDashboardData(forceFresh = false): Promise<any> {
  if (!forceFresh && inflightPromise) {
    return inflightPromise;
  }

  const req = api
    .get(forceFresh ? '/dashboard/stats?fresh=1' : '/dashboard/stats')
    .then((res) => {
      cachedDashboardData = res.data;
      return res.data;
    })
    .finally(() => {
      if (inflightPromise === req) {
        inflightPromise = null;
      }
    });

  inflightPromise = req;
  return req;
}

export function prefetchDashboard(): void {
  if (inflightPromise) return;
  fetchDashboardData(false).catch(() => {
    // Ignore background prefetch errors; DashboardPage handles visible error reporting
  });
}
