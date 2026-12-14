import { act, renderHook } from "@testing-library/react-native";

import { apiFetch, ApiError } from "@/api/client";
import { useCreateService } from "./useCreateService";

jest.mock("@/api/client", () => ({
  ...jest.requireActual("@/api/client"),
  apiFetch: jest.fn(),
}));

const mockedApiFetch = apiFetch as jest.Mock;

const validInput = {
  title: "Consultation",
  price: "25.50",
  duration_minutes: "45",
  description: "Initial consultation",
};

const createdService = {
  id: 1,
  title: "Consultation",
  price: 25.5,
  duration_minutes: 45,
  description: "Initial consultation",
};

describe("useCreateService", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("creates a service with numeric price and duration", async () => {
    mockedApiFetch.mockResolvedValue(createdService);

    const { result } = await renderHook(() => useCreateService());

    await act(async () => {
      await expect(result.current.createService(validInput)).resolves.toEqual(
        createdService
      );
    });

    expect(mockedApiFetch).toHaveBeenCalledWith("/api/v1/services", {
      method: "POST",
      body: JSON.stringify({
        service: {
          title: "Consultation",
          price: 25.5,
          duration_minutes: 45,
          description: "Initial consultation",
        },
      }),
    });

    expect(result.current.error).toBe("");
    expect(result.current.isSaving).toBe(false);
  });

  it("rejects invalid prices without making an API request", async () => {
    const { result } = await renderHook(() => useCreateService());

    await act(async () => {
      await expect(
        result.current.createService({
          ...validInput,
          price: "5.5.5",
        })
      ).resolves.toBeNull();
    });

    expect(mockedApiFetch).not.toHaveBeenCalled();

    expect(result.current.error).toBe(
      "Please enter a valid price (e.g. 25.00)."
    );

    expect(result.current.isSaving).toBe(false);
  });

  it("displays a specific duplicate service name error", async () => {
    mockedApiFetch.mockRejectedValue(
      new ApiError(422, "validation_failed", "Validation failed.", {
        title: [
          {
            type: "taken",
            message: "has already been taken",
          },
        ],
      })
    );

    const { result } = await renderHook(() => useCreateService());

    await act(async () => {
      await expect(
        result.current.createService(validInput)
      ).resolves.toBeNull();
    });

    expect(result.current.error).toBe(
      "A service with that name already exists."
    );

    expect(result.current.isSaving).toBe(false);
  });

  it("displays a specific backend price error", async () => {
    mockedApiFetch.mockRejectedValue(
      new ApiError(422, "validation_failed", "Validation failed.", {
        price: [
          {
            type: "greater_than_or_equal_to",
            message: "must be greater than or equal to 0",
          },
        ],
      })
    );

    const { result } = await renderHook(() => useCreateService());

    await act(async () => {
      await result.current.createService(validInput);
    });

    expect(result.current.error).toBe(
      "Price must be greater than or equal to 0."
    );

    expect(result.current.isSaving).toBe(false);
  });

  it("recovers from a network failure and allows retrying", async () => {
    mockedApiFetch
      .mockRejectedValueOnce(new Error("Network request failed"))
      .mockResolvedValueOnce(createdService);

    const { result } = await renderHook(() => useCreateService());

    await act(async () => {
      await expect(
        result.current.createService(validInput)
      ).resolves.toBeNull();
    });

    expect(result.current.error).toBe("Network request failed");

    expect(result.current.isSaving).toBe(false);

    await act(async () => {
      await expect(result.current.createService(validInput)).resolves.toEqual(
        createdService
      );
    });

    expect(mockedApiFetch).toHaveBeenCalledTimes(2);
    expect(result.current.error).toBe("");
    expect(result.current.isSaving).toBe(false);
  });

  it("prevents duplicate submissions while a request is pending", async () => {
    let resolveRequest!: (service: typeof createdService) => void;

    mockedApiFetch.mockImplementation(
      () =>
        new Promise<typeof createdService>((resolve) => {
          resolveRequest = resolve;
        })
    );

    const { result } = await renderHook(() => useCreateService());

    await act(async () => {
      const firstRequest = result.current.createService(validInput);

      const secondRequest = result.current.createService(validInput);

      await expect(secondRequest).resolves.toBeNull();

      expect(mockedApiFetch).toHaveBeenCalledTimes(1);

      resolveRequest(createdService);

      await expect(firstRequest).resolves.toEqual(createdService);
    });

    expect(result.current.isSaving).toBe(false);
    expect(result.current.error).toBe("");
  });
});
