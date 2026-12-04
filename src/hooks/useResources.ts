import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";

import { apiFetch } from "@/api/client";
import type { Resource } from "@/types/resource";

export function useResources() {
  const [resources, setResources] = useState<Resource[]>([]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const refreshResources = useCallback(async () => {
    setError("");
    setIsLoading(true);

    try {
      const data = await apiFetch<Resource[]>("/api/v1/resources");

      setResources(data);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to load spaces."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshResources();
    }, [refreshResources])
  );

  return {
    resources,
    error,
    isLoading,
    refreshResources,
  };
}
