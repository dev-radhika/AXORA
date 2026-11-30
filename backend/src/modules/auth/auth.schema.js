import { z } from 'zod';

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Enter a valid email address')
  .max(254, 'Email is too long')
  .email('Enter a valid email address');

const passwordField = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must be at most 128 characters');

const nonEmptyPasswordField = z
  .string()
  .min(1, 'Password is required')
  .max(128, 'Password is too long');

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(80, 'Name must be at most 80 characters'),
    email: emailField,
    password: passwordField,
    ageConfirmed: z.literal(true, {
      errorMap: () => ({ message: 'You must confirm that you are at least 18 years old' }),
    }),
    termsVersion: z.string().trim().min(1, 'Terms acceptance is required').max(32),
    privacyVersion: z.string().trim().min(1, 'Privacy policy acceptance is required').max(32),
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailField,
    password: nonEmptyPasswordField,
  })
  .strict();

export const verifyEmailSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid verification token').max(256),
  })
  .strict();

export const resendVerificationSchema = z
  .object({
    email: emailField,
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: emailField,
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid reset token').max(256),
    password: passwordField,
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: nonEmptyPasswordField,
    newPassword: passwordField,
  })
  .strict();

export const googleCompleteSchema = z
  .object({
    ageConfirmed: z.literal(true, {
      errorMap: () => ({ message: 'You must confirm that you are at least 18 years old' }),
    }),
    termsVersion: z.string().trim().min(1, 'Terms acceptance is required').max(32),
    privacyVersion: z.string().trim().min(1, 'Privacy policy acceptance is required').max(32),
  })
  .strict();

export const passwordConfirmSchema = z
  .object({
    password: nonEmptyPasswordField,
  })
  .strict();
