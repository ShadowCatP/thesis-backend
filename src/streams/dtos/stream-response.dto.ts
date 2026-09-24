export interface StreamUserDto {
  id: string;
  username: string;
  avatarUrl: string | null;
}

export interface StreamResponseDto {
  id: string;
  userId: string;
  streamKey: string;
  title: string | null;
  isLive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicStreamDto {
  id: string;
  title: string | null;
  isLive: boolean;
  user: StreamUserDto;
  viewerCount: number;
}

export interface PublicStreamDetailsDto extends PublicStreamDto {
  ownerId: string;
  isOwner: boolean;
  isFollowing: boolean;
  followerCount: number;
}

export interface RecommendedStreamDto {
  id: string;
  title: string | null;
  isLive: boolean;
  viewerCount: number;
  user: StreamUserDto;
}
