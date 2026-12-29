import { IsIn, IsString, MaxLength } from 'class-validator';
import { DIRECT_NETWORKS } from '../saspay.util';
import type { DirectNetwork } from '../saspay.util';

export class DirectPaymentDto {
    @IsIn(DIRECT_NETWORKS)
    network: DirectNetwork;

    @IsString()
    @MaxLength(30)
    phone: string;
}
