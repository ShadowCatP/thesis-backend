export type AccessTokenUser = {
  id: string;
  email: string;
  username: string;
};

export type RefreshTokenUser = AccessTokenUser & {
  refreshToken: string;
};
