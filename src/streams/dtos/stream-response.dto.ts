export interface StreamUserDto {
  id: string;
  username: string;
  avatarUrl: string | null;
}

export interface StreamCategoryDto {
  id: string;
  slug: string;
  name: string;
}

export interface StreamResponseDto {
  id: string;
  userId: string;
  streamKey: string;
  title: string | null;
  isLive: boolean;
  isBanned: boolean;
  banReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicStreamDto {
  id: string;
  title: string | null;
  category: StreamCategoryDto | null;
  user: StreamUserDto;
  viewerCount: number;
}

export interface PublicStreamDetailsDto extends PublicStreamDto {
  ownerId: string;
  isOwner: boolean;
  isModerator: boolean;
  isFollowing: boolean;
  followerCount: number;
}

export interface RecommendedStreamDto {
  id: string;
  title: string | null;
  isLive: boolean;
  category: StreamCategoryDto | null;
  viewerCount: number;
  user: StreamUserDto;
}
