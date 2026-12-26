// Thao tác với cửa sổ cài đặt trong test: tìm theo `data-*`, bấm, gõ.
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import { App } from "../App";
import type { Fake } from "./fakeApi";

export const q = <T extends HTMLElement = HTMLElement>(sel: string) =>
  document.querySelector(sel) as T;
export const input = (sel: string) => q<HTMLInputElement>(sel);
export const all = (sel: string) => [
  ...document.querySelectorAll<HTMLElement>(sel),
];
export const click = (sel: string) =>
  act(async () => {
    fireEvent.click(q(sel));
  });
export const type = (sel: string, value: string) =>
  act(async () => {
    fireEvent.change(q(sel), { target: { value } });
  });
export const press = (sel: string, key: string, more: object = {}) =>
  act(async () => {
    fireEvent.keyDown(q(sel), { key, ...more });
  });
export const settle = () => act(async () => {});

export const said = () => q("[data-notice-text]")?.textContent ?? null;
export const alert = () => q('[role="alert"]')?.textContent || null;
export const dialog = () => q('.scrim [role="dialog"]');
export const ask = () => q('[role="alertdialog"]');

export const layers = () =>
  all("[data-instance]").map((r) => r.dataset.instance);
export const inRow = (id: string, sel: string) =>
  `[data-instance="${id}"] ${sel}`;

/** Mở cửa sổ và chờ tải xong. */
export async function show(f: Fake) {
  const view = render(<App api={f.api} />);
  await waitFor(() => expect(q("[data-scene]")).not.toBeNull());
  return view;
}
