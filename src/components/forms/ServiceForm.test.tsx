import { fireEvent, render } from "@testing-library/react-native";

import { ServiceForm } from "./ServiceForm";

describe("ServiceForm", () => {
  const initialValues = {
    title: "Consultation",
    price: "25.00",
    duration_minutes: 45,
    description: "Initial consultation",
  };

  async function renderForm(
    overrides: Partial<typeof initialValues> = {},
    isSaving = false
  ) {
    const onSubmit = jest.fn();

    const result = await render(
      <ServiceForm
        initialValues={{
          ...initialValues,
          ...overrides,
        }}
        submitLabel="Create Service"
        isSaving={isSaving}
        onSubmit={onSubmit}
      />
    );

    return { ...result, onSubmit };
  }

  it.each(["5.5.5", "abc", "-25", "25.555"])(
    "rejects invalid price %s",
    async (price) => {
      const { getByRole, getByText, onSubmit } = await renderForm({ price });

      await fireEvent.press(getByRole("button", { name: "Create Service" }));

      expect(
        getByText("Please enter a valid price (e.g. 25.00).")
      ).toBeTruthy();

      expect(onSubmit).not.toHaveBeenCalled();
    }
  );

  it("rejects an empty price", async () => {
    const { getByRole, getByText, onSubmit } = await renderForm({ price: "" });

    await fireEvent.press(getByRole("button", { name: "Create Service" }));

    expect(getByText("Price is required.")).toBeTruthy();

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each(["0", "25", "25.5", "25.50"])(
    "accepts valid price %s",
    async (price) => {
      const { getByRole, onSubmit } = await renderForm({ price });

      await fireEvent.press(getByRole("button", { name: "Create Service" }));

      expect(onSubmit).toHaveBeenCalledTimes(1);

      expect(onSubmit).toHaveBeenCalledWith({
        title: "Consultation",
        price,
        duration_minutes: "45",
        description: "Initial consultation",
      });
    }
  );

  it("rejects a blank service title", async () => {
    const { getByRole, getByText, onSubmit } = await renderForm({
      title: "   ",
    });

    await fireEvent.press(getByRole("button", { name: "Create Service" }));

    expect(getByText("Service name can't be blank.")).toBeTruthy();

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rejects a zero-minute duration", async () => {
    const { getByRole, getByText, onSubmit } = await renderForm({
      duration_minutes: 0,
    });

    await fireEvent.press(getByRole("button", { name: "Create Service" }));

    expect(getByText("Duration must be greater than 0 minutes.")).toBeTruthy();

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("allows price correction without losing other values", async () => {
    const { getByRole, getByLabelText, getByText, queryByText, onSubmit } =
      await renderForm({ price: "5.5.5" });

    await fireEvent.press(getByRole("button", { name: "Create Service" }));

    expect(getByText("Please enter a valid price (e.g. 25.00).")).toBeTruthy();

    const priceInput = getByLabelText("Service price");

    expect(priceInput.props.editable).toBe(true);

    await fireEvent.changeText(priceInput, "25.50");

    expect(queryByText("Please enter a valid price (e.g. 25.00).")).toBeNull();

    await fireEvent.press(getByRole("button", { name: "Create Service" }));

    expect(onSubmit).toHaveBeenCalledTimes(1);

    expect(onSubmit).toHaveBeenCalledWith({
      title: "Consultation",
      price: "25.50",
      duration_minutes: "45",
      description: "Initial consultation",
    });
  });

  it("prevents submission while saving", async () => {
    const { getByRole, getByLabelText, onSubmit } = await renderForm({}, true);

    const button = getByRole("button", {
      name: "Saving...",
    });

    expect(button).toBeDisabled();

    expect(getByLabelText("Service title").props.editable).toBe(false);

    expect(getByLabelText("Service price").props.editable).toBe(false);

    await fireEvent.press(button);

    expect(onSubmit).not.toHaveBeenCalled();
  });
});
