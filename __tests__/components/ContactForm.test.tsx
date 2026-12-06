import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ContactForm from "@/components/ContactForm";
import {
  TURNSTILE_TEST_TOKEN,
  resetSpy,
} from "@/__tests__/mocks/react-turnstile";

// The real Turnstile widget needs Cloudflare's script, which never loads in
// jsdom. Swap in a stub that lets each test decide when the bot check passes.
vi.mock(
  "@marsidev/react-turnstile",
  () => import("@/__tests__/mocks/react-turnstile")
);

type User = ReturnType<typeof userEvent.setup>;

const mockFetch = (ok: boolean, message: string) =>
  vi.fn().mockResolvedValue({
    ok,
    json: () => Promise.resolve({ message }),
  });

const fillForm = async (user: User) => {
  await user.type(screen.getByLabelText("Full Name"), "Alice");
  await user.type(screen.getByLabelText("Email"), "alice@example.com");
  await user.type(screen.getByLabelText("Subject"), "Inquiry");
  await user.type(screen.getByLabelText("Message"), "Hello there");
};

const passBotCheck = (user: User) =>
  user.click(screen.getByRole("button", { name: "Simulate bot check pass" }));

const sendButton = () => screen.getByRole("button", { name: "Send Message" });

const fillAndSubmit = async (user: User) => {
  await fillForm(user);
  await passBotCheck(user);
  await user.click(sendButton());
};

afterEach(() => {
  vi.unstubAllGlobals();
  resetSpy.mockClear();
});

describe("ContactForm", () => {
  // ── field rendering ───────────────────────────────────────────────────────
  it("renders all visible form fields", () => {
    render(<ContactForm />);
    expect(screen.getByLabelText("Full Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Subject")).toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toBeInTheDocument();
  });

  it("renders the submit button", () => {
    render(<ContactForm />);
    expect(sendButton()).toBeInTheDocument();
  });

  // ── input state ───────────────────────────────────────────────────────────
  it("updates the name field on input", async () => {
    const user = userEvent.setup();
    render(<ContactForm />);
    const input = screen.getByLabelText("Full Name") as HTMLInputElement;
    await user.type(input, "Alice");
    expect(input.value).toBe("Alice");
  });

  it("updates the email field on input", async () => {
    const user = userEvent.setup();
    render(<ContactForm />);
    const input = screen.getByLabelText("Email") as HTMLInputElement;
    await user.type(input, "alice@example.com");
    expect(input.value).toBe("alice@example.com");
  });

  it("updates the message field on input", async () => {
    const user = userEvent.setup();
    render(<ContactForm />);
    const textarea = screen.getByLabelText("Message") as HTMLTextAreaElement;
    await user.type(textarea, "Hello there");
    expect(textarea.value).toBe("Hello there");
  });

  // ── Turnstile bot check ───────────────────────────────────────────────────
  it("keeps the submit button disabled until the bot check passes", async () => {
    const user = userEvent.setup();
    const spy = mockFetch(true, "OK");
    vi.stubGlobal("fetch", spy);

    render(<ContactForm />);
    await fillForm(user);
    expect(sendButton()).toBeDisabled();

    await user.click(sendButton());
    expect(spy).not.toHaveBeenCalled();

    await passBotCheck(user);
    expect(sendButton()).toBeEnabled();
  });

  it("disables the submit button again when the bot check expires", async () => {
    const user = userEvent.setup();
    render(<ContactForm />);
    await passBotCheck(user);
    expect(sendButton()).toBeEnabled();

    await user.click(
      screen.getByRole("button", { name: "Simulate bot check expiry" })
    );
    expect(sendButton()).toBeDisabled();
  });

  // ── loading state ─────────────────────────────────────────────────────────
  it("disables the button and shows Sending... while submitting", async () => {
    const user = userEvent.setup();
    let resolveJson!: (v: unknown) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          new Promise((r) => {
            resolveJson = r;
          }),
      })
    );

    render(<ContactForm />);
    await fillAndSubmit(user);

    expect(sendButton()).toBeDisabled();
    expect(screen.getByText("Sending...")).toBeInTheDocument();

    resolveJson({ message: "Sent" });
    await screen.findByText("Email sent successfully!");
  });

  // ── successful submission ─────────────────────────────────────────────────
  it("shows success message and resets form on successful submission", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockFetch(true, "ignored"));

    render(<ContactForm />);
    await fillAndSubmit(user);

    expect(
      await screen.findByText("Email sent successfully!")
    ).toBeInTheDocument();
    expect((screen.getByLabelText("Full Name") as HTMLInputElement).value).toBe(
      ""
    );
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Subject") as HTMLInputElement).value).toBe(
      ""
    );
    expect(
      (screen.getByLabelText("Message") as HTMLTextAreaElement).value
    ).toBe("");
  });

  it("requires a fresh bot check before sending again", async () => {
    // Turnstile tokens are single-use, so the form resets the widget after
    // every submission and the button stays disabled until it passes again.
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockFetch(true, "ignored"));

    render(<ContactForm />);
    await fillAndSubmit(user);
    await screen.findByText("Email sent successfully!");

    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(sendButton()).toBeDisabled();

    await passBotCheck(user);
    expect(sendButton()).toBeEnabled();
  });

  // ── API error response ────────────────────────────────────────────────────
  it("shows error message from API and preserves form data on failure", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", mockFetch(false, "Bot verification failed"));

    render(<ContactForm />);
    await fillAndSubmit(user);

    expect(
      await screen.findByText("Bot verification failed")
    ).toBeInTheDocument();
    expect((screen.getByLabelText("Full Name") as HTMLInputElement).value).toBe(
      "Alice"
    );
    expect(
      (screen.getByLabelText("Message") as HTMLTextAreaElement).value
    ).toBe("Hello there");
    expect(resetSpy).toHaveBeenCalledTimes(1);
  });

  // ── network error ─────────────────────────────────────────────────────────
  it("shows fallback error message on network failure", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Network down"))
    );

    render(<ContactForm />);
    await fillAndSubmit(user);

    expect(await screen.findByText("Error sending email.")).toBeInTheDocument();
  });

  // ── fetch payload ─────────────────────────────────────────────────────────
  it("posts the form fields, empty honeypot and Turnstile token as JSON", async () => {
    const user = userEvent.setup();
    const spy = mockFetch(true, "ignored");
    vi.stubGlobal("fetch", spy);

    render(<ContactForm />);
    await fillAndSubmit(user);
    await screen.findByText("Email sent successfully!");

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith("/api/send-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Alice",
        email: "alice@example.com",
        subject: "Inquiry",
        message: "Hello there",
        website: "",
        turnstileToken: TURNSTILE_TEST_TOKEN,
      }),
    });
  });
});
