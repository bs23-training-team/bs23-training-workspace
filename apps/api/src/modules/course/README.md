# API module: `course`


## Suggested layout

```
course/
├── course.module.ts          # CatalogModule: add it to `imports` in src/app.module.ts
├── course.controller.ts      # HTTP routes (thin: validate input, call the service)
├── course.service.ts         # business rules (uses PrismaService)
├── dto/                      # request/response classes; shared shapes go to packages/contracts
└── course.service.spec.ts    # tests (Vitest)
```


