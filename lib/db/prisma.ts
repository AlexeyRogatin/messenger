/* eslint-disable @typescript-eslint/no-explicit-any */
import { Prisma, PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const adapter = new PrismaPg(pool);

const globalForPrisma = global as unknown as { prisma: PrismaClient };

const prismaClient = globalForPrisma.prisma || new PrismaClient({ adapter });

export const prisma = prismaClient.$extends(
  Prisma.defineExtension({
    name: "fuzzySearchExtension",
    model: {
      $allModels: {
        async fuzzySearch<T, A>(
          this: T,
          args: {
            query: string;
            fields: (keyof Prisma.Payload<T, "findMany">["scalars"])[];
            take?: number;
            skip?: number;
          },
        ): Promise<Prisma.Result<T, A, "findMany">> {
          const { query, fields } = args;
          const context = Prisma.getExtensionContext(this);

          if (!query) {
            return (context as any).findMany();
          }

          const searchWords = query.split(/\s+/).filter(Boolean);

          return (context as any).findMany({
            where: {
              AND: searchWords.map((word) => ({
                OR: fields.map((field) => ({
                  [field]: { contains: word, mode: "insensitive" },
                })),
              })),
            },
            take: args.take,
            skip: args.skip,
          });
        },
      },
    },
  }),
);
