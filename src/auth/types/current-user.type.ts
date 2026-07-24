export type AccessTokenUser = {
  id: string;
  email: string;
};

export type RefreshTokenUser = AccessTokenUser & {
  refreshToken: string;
};
