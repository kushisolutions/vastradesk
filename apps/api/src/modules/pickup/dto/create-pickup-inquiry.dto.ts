import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export const PICKUP_SLOT_WINDOWS = ['MORNING', 'AFTERNOON', 'EVENING'] as const;
export type PickupSlotWindow = (typeof PICKUP_SLOT_WINDOWS)[number];

export class CreatePickupInquiryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  customerName!: string;

  @IsString()
  @Matches(/^[6-9]\d{9}$/, {
    message: 'Enter a valid 10-digit Indian mobile number.',
  })
  customerPhone!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(250)
  addressLine!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  landmark?: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'Enter a valid 6-digit pincode.' })
  pincode!: string;

  @IsDateString()
  preferredDate!: string;

  @IsIn(PICKUP_SLOT_WINDOWS)
  slotWindow!: PickupSlotWindow;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}