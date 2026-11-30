import "reflect-metadata";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { join } from "node:path";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { HttpExceptionFilter } from "./common/filters/http-exception.filter";
import { TransformInterceptor } from "./common/interceptors/transform.interceptor";
import { LoggingInterceptor } from "./common/interceptors/logging.interceptor";
import { AppValidationPipe } from "./common/pipes/validation.pipe";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });
  app.useStaticAssets(
    join(process.cwd(), process.env.UPLOAD_DIR ?? "uploads", "public"),
    { prefix: "/uploads/" },
  );
  const config = app.get(ConfigService);
  app.enableShutdownHooks();
  app.setGlobalPrefix("api");
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.enableCors({
    origin: (config.get<string>("CORS_ORIGINS") ?? "http://localhost:3000")
      .split(",")
      .map((v) => v.trim()),
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
  });
  app.useGlobalPipes(new AppValidationPipe());
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new TransformInterceptor(),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle("Safarnama Tours API")
    .setDescription("Public website, customer portal and administration API")
    .setVersion("1.0.0")
    .addBearerAuth()
    .build();
  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);

  console.log("Swagger OpenAPI version:", swaggerDocument.openapi);
  console.log("Swagger API title:", swaggerDocument.info?.title);
  console.log(
    "Swagger paths count:",
    Object.keys(swaggerDocument.paths ?? {}).length,
  );

  SwaggerModule.setup("docs", app, swaggerDocument, { useGlobalPrefix: true });

  const port = config.get<number>("PORT", 3001);
  await app.listen(port, "0.0.0.0");
  console.log(`Safarnama API listening on http://localhost:${port}/api`);
  console.log(`Swagger docs: http://localhost:${port}/api/docs`);
}

void bootstrap();
