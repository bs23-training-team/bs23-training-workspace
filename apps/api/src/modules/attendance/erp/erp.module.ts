import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DummyErpClient } from './dummy-erp.client.js';
import { ERP_CLIENT, type ErpClient } from './erp.client.js';
import { HttpErpClient } from './http-erp.client.js';

/** Picks the ERP client by ERP_PROVIDER. The default is `dummy`, in code. */
export function createErpClient(cfg: ConfigService): ErpClient {
  return cfg.get<string>('ERP_PROVIDER', 'dummy') === 'http'
    ? new HttpErpClient(cfg) // EMPTY STUB now
    : new DummyErpClient(cfg);
}

@Module({
  providers: [{ provide: ERP_CLIENT, inject: [ConfigService], useFactory: createErpClient }],
  exports: [ERP_CLIENT],
})
export class ErpModule {}
