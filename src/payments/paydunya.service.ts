import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class PayDunyaService {
    private readonly logger = new Logger(PayDunyaService.name);
    private readonly baseUrl = 'https://paydunya.com/api/v1';

    constructor(
        private configService: ConfigService,
        private httpService: HttpService,
    ) { }

    private get headers() {
        return {
            'payload-api-key': this.configService.get('PAYDUNYA_MASTER_KEY'),
            'payload-token': this.configService.get('PAYDUNYA_TOKEN'),
            'Content-Type': 'application/json',
        };
    }

    async createCheckout(data: {
        items: any[];
        totalAmount: number;
        description: string;
        orderId: string;
    }) {
        const payload = {
            invoice: {
                total_amount: data.totalAmount,
                description: data.description,
            },
            store: {
                name: 'Dread Locks by CM2',
            },
            actions: {
                cancel_url: this.configService.get('PAYDUNYA_CANCEL_URL'),
                return_url: this.configService.get('PAYDUNYA_RETURN_URL'),
                callback_url: this.configService.get('PAYDUNYA_CALLBACK_URL'),
            },
            custom_data: {
                order_id: data.orderId,
            },
        };

        try {
            const response = await firstValueFrom(
                this.httpService.post(`${this.baseUrl}/checkout-invoice/create`, payload, {
                    headers: this.headers,
                }),
            );

            if (response.data.response_code === '00') {
                return {
                    token: response.data.token,
                    url: response.data.response_text,
                    response_code: response.data.response_code,
                };
            } else {
                this.logger.error(`PayDunya Error: ${response.data.response_text}`);
                throw new Error(response.data.response_text);
            }
        } catch (error) {
            this.logger.error(`PayDunya Request Failed: ${error.message}`);
            throw error;
        }
    }

    async verifyPayment(token: string) {
        try {
            const response = await firstValueFrom(
                this.httpService.get(`${this.baseUrl}/checkout-invoice/confirm/${token}`, {
                    headers: this.headers,
                }),
            );

            return response.data;
        } catch (error) {
            this.logger.error(`PayDunya Verification Failed: ${error.message}`);
            throw error;
        }
    }
}
