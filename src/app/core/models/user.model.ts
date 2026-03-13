export interface User {
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SignUpData {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phone?: string;
  farm?: string;
  region?: string;
  avatar?: File;
}

export interface SignInData {
  email: string;
  password: string;
  remember?: boolean;
}