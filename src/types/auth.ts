import type { User } from "./user";

export type LoginResponse = {
  token: string;
};

export type RegisterResponse = {
  token: string;
  user: User;
};
