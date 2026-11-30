import { useQuery, useMutation } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import type { PredictInput } from "@shared/routes";

export function useSatellites(search?: string, limit: number = 50) {
  return useQuery({
    queryKey: [api.satellites.list.path, search, limit],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.append("search", search);
      if (limit) params.append("limit", limit.toString());
      
      const url = `${api.satellites.list.path}?${params.toString()}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch satellites");
      return api.satellites.list.responses[200].parse(await res.json());
    },
  });
}

export function useSatellite(id: number) {
  return useQuery({
    queryKey: [api.satellites.get.path, id],
    queryFn: async () => {
      if (!id || isNaN(id)) throw new Error("Invalid ID");
      const url = buildUrl(api.satellites.get.path, { id });
      const res = await fetch(url, { credentials: "include" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch satellite");
      return api.satellites.get.responses[200].parse(await res.json());
    },
    enabled: !!id && !isNaN(id),
  });
}

export function useDebris(search?: string, limit: number = 50) {
  return useQuery({
    queryKey: [api.debris.list.path, search, limit],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.append("search", search);
      if (limit) params.append("limit", limit.toString());
      
      const url = `${api.debris.list.path}?${params.toString()}`;
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch debris");
      return api.debris.list.responses[200].parse(await res.json());
    },
  });
}

export function usePredictCollision() {
  return useMutation({
    mutationFn: async (data: PredictInput) => {
      const validated = api.conjunctions.predict.input.parse(data);
      const res = await fetch(api.conjunctions.predict.path, {
        method: api.conjunctions.predict.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });
      
      if (!res.ok) {
        if (res.status === 400) {
          const error = api.conjunctions.predict.responses[400].parse(await res.json());
          throw new Error(error.message);
        }
        throw new Error("Failed to predict conjunctions");
      }
      return api.conjunctions.predict.responses[200].parse(await res.json());
    },
  });
}
