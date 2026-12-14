import { fireEvent, render, waitFor } from "@testing-library/react-native";

import { AppointmentForm } from "./AppointmentForm";
import type { ComponentProps } from "react";
import { fetchAvailability } from "@/api/availability";
import {
  appointmentToPickerDate,
  pickerDateToScheduledAt,
} from "@/utils/dateFormatting";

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
        id: 4,
        title: "Treatment",
        price: 150,
        duration_minutes: 90,
        description: null,
      },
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

describe("AppointmentForm duration", () => {
  const availableSlot = "2027-01-15T15:30:00Z";

  beforeEach(() => {
    jest.clearAllMocks();

    (fetchAvailability as jest.Mock).mockResolvedValue({
      timezone: "America/New_York",
      slots: [availableSlot],
      candidate_slots: [availableSlot],
    });
  });

  async function renderForm(overrides: Partial<FormProps> = {}) {
    const props = buildProps(overrides);

    const result = await render(<AppointmentForm {...props} />);

    async function changePicker(
      testID: string,
      value: string | number,
      index: number
    ) {
      await fireEvent(result.getByTestId(testID), "change", {
        nativeEvent: {
          newValue: value,
          newIndex: index,
        },
      });
    }

    async function addService(serviceId: number) {
      await changePicker("service-picker", String(serviceId), 1);

      await fireEvent.press(
        result.getByRole("button", { name: "Add Service" })
      );
    }

    async function changeHours(hours: number) {
      await changePicker("appointment-duration-hours", hours, hours);
    }

    async function changeMinutes(minutes: number) {
      await changePicker("appointment-duration-minutes", minutes, minutes);
    }

    function expectDuration(hours: number, minutes: number) {

      expect(
        result.getByTestId("appointment-duration-hours").props.items[result.getByTestId("appointment-duration-hours").props.selectedIndex]?.value
      ).toBe(hours);

      expect(
        result.getByTestId("appointment-duration-minutes").props.items[result.getByTestId("appointment-duration-minutes").props.selectedIndex]?.value
      ).toBe(minutes);
    }

    async function selectSpace() {
      await changePicker("appointment-resource-picker", "3", 1);
    }

    async function selectAvailableTime() {
      await waitFor(() => {
        expect(result.getByTestId("appointment-time-picker")).toBeTruthy();
      });

      await changePicker("appointment-time-picker", availableSlot, 1);
    }

    async function submit() {
      await fireEvent.press(
        result.getByRole("button", {
          name: props.submitLabel,
        })
      );
    }

    return {
      ...result,
      props,
      addService,
      changeHours,
      changeMinutes,
      expectDuration,
      selectSpace,
      selectAvailableTime,
      submit,
    };
  }

  it("initializes a new appointment with zero hours and minutes", async () => {
    const form = await renderForm({
      initialValues: null,
    });

    form.expectDuration(0, 0);

    expect(fetchAvailability).not.toHaveBeenCalled();
  });

  it("calculates the duration of a selected service", async () => {
    const form = await renderForm();

    await form.addService(2);

    form.expectDuration(0, 45);

    expect(form.getByText("Total time: 45 minutes")).toBeTruthy();
  });

  it("calculates the combined duration of multiple services", async () => {
    const form = await renderForm();

    await form.addService(2);
    await form.addService(4);

    form.expectDuration(2, 15);
  });

  it("recalculates the duration when a service is removed", async () => {
    const form = await renderForm();

    await form.addService(2);
    await form.addService(4);

    await fireEvent.press(form.getAllByRole("button", { name: "Remove" })[0]);

    form.expectDuration(1, 30);
  });

  it("allows a manual duration override", async () => {
    const form = await renderForm();

    await form.addService(2);

    await form.changeHours(2);
    await form.changeMinutes(30);

    form.expectDuration(2, 30);

    expect(
      form.getByRole("button", {
        name: "Use Service Duration",
      })
    ).toBeTruthy();

    await form.submit();

    expect(form.props.onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        duration_minutes: 150,
        duration_overridden: true,
        service_ids: [2],
      })
    );
  });

  it("preserves a manual duration override when services change", async () => {
    const form = await renderForm();

    await form.addService(2);

    await form.changeHours(3);
    await form.changeMinutes(0);

    await form.addService(4);

    form.expectDuration(3, 0);

    await fireEvent.press(form.getAllByRole("button", { name: "Remove" })[0]);

    form.expectDuration(3, 0);
  });

  it("restores the calculated service duration", async () => {
    const form = await renderForm();

    await form.addService(2);
    await form.addService(4);

    await form.changeHours(4);
    await form.changeMinutes(0);

    await fireEvent.press(
      form.getByRole("button", {
        name: "Use Service Duration",
      })
    );

    form.expectDuration(2, 15);

    expect(
      form.queryByRole("button", {
        name: "Use Service Duration",
      })
    ).toBeNull();

    await form.submit();

    expect(form.props.onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        duration_minutes: 135,
        duration_overridden: false,
        service_ids: [2, 4],
      })
    );
  });

  it("refreshes availability when a new appointment duration changes", async () => {
    const form = await renderForm({
      initialValues: null,
    });

    await form.addService(2);
    await form.selectSpace();
    await form.selectAvailableTime();

    const requestCount = (fetchAvailability as jest.Mock).mock.calls.length;

    await form.changeHours(1);

    form.expectDuration(1, 45);

    await waitFor(() => {
      expect(fetchAvailability).toHaveBeenCalledTimes(requestCount + 1);
    });

    expect(fetchAvailability).toHaveBeenLastCalledWith({
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      durationMinutes: 105,
      resourceId: 3,
    });

    await waitFor(() => {
      expect(
        form.getByTestId("appointment-time-picker").props.items[form.getByTestId("appointment-time-picker").props.selectedIndex]?.value
      ).toBe("");
    });

    expect(
      form.getByRole("button", {
        name: "Create Appointment",
      })
    ).toBeDisabled();
  });

  it("preserves availability when services change without changing the overridden duration", async () => {
    const form = await renderForm({
      initialValues: null,
    });

    await form.addService(2);

    await form.changeHours(2);
    await form.changeMinutes(30);

    await form.selectSpace();
    await form.selectAvailableTime();

    const requestCount = (fetchAvailability as jest.Mock).mock.calls.length;

    await form.addService(4);

    form.expectDuration(2, 30);

    expect(fetchAvailability).toHaveBeenCalledTimes(requestCount);

    expect(
      form.getByTestId("appointment-time-picker").props.items[form.getByTestId("appointment-time-picker").props.selectedIndex]?.value
    ).toBe(availableSlot);

    expect(
      form.getByRole("button", {
        name: "Create Appointment",
      })
    ).not.toBeDisabled();
  });

  it("preserves availability when selecting an unchanged duration", async () => {
    const form = await renderForm({
      initialValues: null,
    });

    await form.addService(2);
    await form.selectSpace();
    await form.selectAvailableTime();

    const requestCount = (fetchAvailability as jest.Mock).mock.calls.length;

    await form.changeMinutes(45);

    form.expectDuration(0, 45);

    expect(fetchAvailability).toHaveBeenCalledTimes(requestCount);

    expect(
      form.getByTestId("appointment-time-picker").props.items[form.getByTestId("appointment-time-picker").props.selectedIndex]?.value
    ).toBe(availableSlot);
  });

  it("preserves availability when restoring an unchanged service duration", async () => {
    const form = await renderForm({
      initialValues: null,
    });

    await form.addService(2);

    await form.changeHours(1);
    await form.changeHours(0);

    await form.selectSpace();
    await form.selectAvailableTime();

    const requestCount = (fetchAvailability as jest.Mock).mock.calls.length;

    await fireEvent.press(
      form.getByRole("button", {
        name: "Use Service Duration",
      })
    );

    form.expectDuration(0, 45);

    expect(fetchAvailability).toHaveBeenCalledTimes(requestCount);

    expect(
      form.getByTestId("appointment-time-picker").props.items[form.getByTestId("appointment-time-picker").props.selectedIndex]?.value
    ).toBe(availableSlot);
  });

  it("submits the overridden duration when creating an appointment", async () => {
    const form = await renderForm({
      initialValues: null,
    });

    await form.addService(2);

    await form.changeHours(2);
    await form.changeMinutes(30);

    await form.selectSpace();
    await form.selectAvailableTime();
    await form.submit();

    expect(form.props.onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        client_id: 1,
        resource_id: 3,
        duration_minutes: 150,
        duration_overridden: true,
        service_ids: [2],
        scheduled_at: pickerDateToScheduledAt(
          appointmentToPickerDate(availableSlot, form.props.timezone)
        ),
      })
    );
  });

  it("initializes an existing appointment with its saved duration", async () => {
    const initialValues = {
      ...buildProps().initialValues!,
      duration_minutes: 150,
      duration_overridden: true,
    };

    const form = await renderForm({
      initialValues,
    });

    form.expectDuration(2, 30);

    expect(fetchAvailability).not.toHaveBeenCalled();
  });

  it("preserves the scheduled time when editing the duration", async () => {
    const form = await renderForm({
      submitLabel: "Update Appointment",
    });

    await form.addService(2);

    const originalTime = pickerDateToScheduledAt(
      appointmentToPickerDate(
        form.props.initialValues!.scheduled_at,
        form.props.timezone
      )
    );

    await form.changeHours(2);
    await form.changeMinutes(30);

    await form.submit();

    expect(form.props.onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        scheduled_at: originalTime,
        duration_minutes: 150,
        duration_overridden: true,
      })
    );

    expect(fetchAvailability).not.toHaveBeenCalled();
  });

  it("allows saving an existing appointment with zero duration", async () => {
    const form = await renderForm({
      submitLabel: "Update Appointment",
    });

    await form.addService(2);
    await form.changeMinutes(0);

    form.expectDuration(0, 0);

    await form.submit();

    expect(form.props.onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        duration_minutes: 0,
        duration_overridden: true,
        service_ids: [2],
      })
    );
  });

  it("reopens a zero-duration appointment correctly", async () => {
    const initialValues = {
      ...buildProps().initialValues!,
      duration_minutes: 0,
      duration_overridden: true,
    };

    const form = await renderForm({
      initialValues,
    });

    form.expectDuration(0, 0);

    expect(
      form.getByRole("button", {
        name: "Use Service Duration",
      })
    ).toBeTruthy();

    expect(fetchAvailability).not.toHaveBeenCalled();
  });

  it("does not fetch availability for a new zero-duration appointment", async () => {
    const form = await renderForm({
      initialValues: null,
    });

    await form.addService(2);
    await form.selectSpace();
    await form.selectAvailableTime();

    const requestCount = (fetchAvailability as jest.Mock).mock.calls.length;

    await form.changeMinutes(0);

    form.expectDuration(0, 0);

    expect(fetchAvailability).toHaveBeenCalledTimes(requestCount);

    expect(form.queryByTestId("appointment-time-picker")).toBeNull();

    expect(
      form.getByRole("button", {
        name: "Create Appointment",
      })
    ).toBeDisabled();

    await form.submit();

    expect(form.props.onSubmit).not.toHaveBeenCalled();
  });
});
