import { fireEvent, render, waitFor } from "@testing-library/react-native";

import { AppointmentForm } from "./AppointmentForm";
import type { ComponentProps } from "react";

jest.mock("@/api/availability", () => ({
  fetchAvailability: jest.fn().mockResolvedValue({
    slots: [],
    candidate_slots: [],
  }),
}));

type FormProps = ComponentProps<typeof AppointmentForm>;

function buildProps(overrides: Partial<FormProps> = {}): FormProps {
  return {
    timezone: "America/New_York",
    initialClientId: "1",
    initialValues: {
      id: 20,
      user_id: 10,
      client_id: 1,
      resource_id: 3,
      client: {
        id: 1,
        first_name: "Jane",
        last_name: "Doe",
      },
      resource: {
        id: 3,
        name: "Room A",
      },
      scheduled_at: "2026-01-15T02:30:00Z",
      status: "scheduled",
      notes: null,
      duration_minutes: 0,
      duration_overridden: false,
      services: [],
    },
    clients: [
      {
        id: 1,
        user_id: 1,
        first_name: "Jane",
        last_name: "Doe",
        email: "jane@example.com",
        phone: null,
        address_line1: null,
        address_line2: null,
        city: null,
        state: null,
        postal_code: null,
      },
    ],
    resources: [
      {
        id: 3,
        name: "Room A",
      },
    ],
    services: [
      {
        id: 2,
        title: "Consultation",
        price: 100,
        duration_minutes: 45,
        description: null,
      },
    ],
    submitLabel: "Create Appointment",
    isSaving: false,
    onNewClient: jest.fn(),
    onSubmit: jest.fn(),
    ...overrides,
  };
}

describe("AppointmentForm", () => {
  it("calculates service duration and submits appointment values", async () => {
    const props = buildProps();

    const { getByRole, getByTestId, getByText } = await render(
      <AppointmentForm {...props} />
    );

    await fireEvent(getByTestId("service-picker"), "change", {
      nativeEvent: {
        newValue: "2",
        newIndex: 1,
      },
    });

    await fireEvent.press(getByRole("button", { name: "Add Service" }));

    await waitFor(() =>
      expect(getByText("Total time: 45 minutes")).toBeTruthy()
    );

    await fireEvent.press(getByRole("button", { name: "Create Appointment" }));

    expect(props.onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        client_id: 1,
        resource_id: 3,
        duration_minutes: 45,
        duration_overridden: false,
        service_ids: [2],
        status: "scheduled",
        scheduled_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
      })
    );

    expect(props.onNewClient).not.toHaveBeenCalled();
  });

  it("displays appointment service validation errors", async () => {
    const { getByText, queryByText } = await render(
      <AppointmentForm
        {...buildProps({
          error: "Validation failed.",
          fieldErrors: {
            appointment_services: [
              {
                type: "invalid",
                message: "is invalid",
              },
            ],
          },
        })}
      />
    );

    expect(getByText("Services: is invalid")).toBeTruthy();
    expect(queryByText("Validation failed.")).toBeNull();
  });

  it("preserves existing inline resource errors", async () => {
    const { getAllByText, queryByText } = await render(
      <AppointmentForm
        {...buildProps({
          error: "Validation failed.",
          fieldErrors: {
            resource: [
              {
                type: "unavailable",
                message: "is already booked",
              },
            ],
          },
        })}
      />
    );

    expect(getAllByText("Space is already booked")).toHaveLength(1);
    expect(queryByText("Validation failed.")).toBeNull();
  });

  it("displays inline and unhandled errors together", async () => {
    const { getByText, queryByText } = await render(
      <AppointmentForm
        {...buildProps({
          error: "Validation failed.",
          fieldErrors: {
            resource: [
              {
                type: "unavailable",
                message: "is already booked",
              },
            ],
            appointment_services: [
              {
                type: "invalid",
                message: "is invalid",
              },
            ],
          },
        })}
      />
    );

    expect(getByText("Space is already booked")).toBeTruthy();
    expect(getByText("Services: is invalid")).toBeTruthy();
    expect(queryByText("Validation failed.")).toBeNull();
  });

  it("displays multiple unhandled validation errors", async () => {
    const { getByText } = await render(
      <AppointmentForm
        {...buildProps({
          error: "Validation failed.",
          fieldErrors: {
            appointment_services: [
              {
                type: "invalid",
                message: "is invalid",
              },
            ],
            notes: [
              {
                type: "too_long",
                message: "is too long",
              },
            ],
            base: [
              {
                type: "invalid",
                message: "Appointment could not be scheduled.",
              },
            ],
          },
        })}
      />
    );

    expect(getByText("Services: is invalid")).toBeTruthy();
    expect(getByText("Notes: is too long")).toBeTruthy();
    expect(getByText("Appointment could not be scheduled.")).toBeTruthy();
  });

  it("does not display duplicate unhandled errors", async () => {
    const { getAllByText } = await render(
      <AppointmentForm
        {...buildProps({
          error: "Validation failed.",
          fieldErrors: {
            appointment_services: [
              {
                type: "invalid",
                message: "is invalid",
              },
              {
                type: "invalid",
                message: "is invalid",
              },
            ],
          },
        })}
      />
    );

    expect(getAllByText("Services: is invalid")).toHaveLength(1);
  });

  it("displays errors for unexpected backend fields", async () => {
    const { getByText } = await render(
      <AppointmentForm
        {...buildProps({
          error: "Validation failed.",
          fieldErrors: {
            unexpected_field: [
              {
                type: "invalid",
                message: "is invalid",
              },
            ],
          },
        })}
      />
    );

    expect(getByText("unexpected field: is invalid")).toBeTruthy();
  });

  it("displays a general error when validation details are absent", async () => {
    const { getByText } = await render(
      <AppointmentForm
        {...buildProps({
          error: "Unable to create appointment.",
        })}
      />
    );

    expect(getByText("Unable to create appointment.")).toBeTruthy();
  });

  it("displays the generic validation error when details are empty", async () => {
    const { getByText } = await render(
      <AppointmentForm
        {...buildProps({
          error: "Validation failed.",
          fieldErrors: {
            appointment_services: [],
          },
        })}
      />
    );

    expect(getByText("Validation failed.")).toBeTruthy();
  });

  it("displays status errors inline when editing", async () => {
    const { getAllByText, queryByText } = await render(
      <AppointmentForm
        {...buildProps({
          error: "Validation failed.",
          fieldErrors: {
            status: [
              {
                type: "invalid",
                message: "is not included in the list",
              },
            ],
          },
        })}
      />
    );

    expect(getAllByText("is not included in the list")).toHaveLength(1);

    expect(queryByText("Status: is not included in the list")).toBeNull();
  });

  it("displays status errors when creating an appointment", async () => {
    const { getByText } = await render(
      <AppointmentForm
        {...buildProps({
          initialValues: null,
          error: "Validation failed.",
          fieldErrors: {
            status: [
              {
                type: "invalid",
                message: "is not included in the list",
              },
            ],
          },
        })}
      />
    );

    expect(getByText("Status: is not included in the list")).toBeTruthy();
  });

  it("allows submission to be retried after a validation failure", async () => {
    const props = buildProps({
      error: "Validation failed.",
      fieldErrors: {
        appointment_services: [
          {
            type: "invalid",
            message: "is invalid",
          },
        ],
      },
    });

    const { getByRole, getByText, rerender, queryByText } = await render(
      <AppointmentForm {...props} />
    );

    expect(getByText("Services: is invalid")).toBeTruthy();

    await fireEvent.press(getByRole("button", { name: "Create Appointment" }));

    expect(props.onSubmit).toHaveBeenCalledTimes(1);

    await rerender(<AppointmentForm {...props} error="" fieldErrors={{}} />);

    expect(queryByText("Services: is invalid")).toBeNull();
  });
});
