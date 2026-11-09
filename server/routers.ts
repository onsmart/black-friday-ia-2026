import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import {
  exportLeads,
  getLeadAccess,
  leadExportInputSchema,
  leadInterestInputSchema,
  leadListInputSchema,
  leadSubmitSchema,
  listLeads,
  recordLeadInterest,
  submitLead,
} from "./leads";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  leads: router({
    submit: publicProcedure
      .input(leadSubmitSchema)
      .mutation(({ ctx, input }) => submitLead(ctx, input)),
    interest: publicProcedure
      .input(leadInterestInputSchema)
      .mutation(({ ctx, input }) => recordLeadInterest(ctx, input)),
    access: publicProcedure.query(({ ctx }) => getLeadAccess(ctx.user)),
    list: publicProcedure
      .input(leadListInputSchema)
      .query(({ ctx, input }) => listLeads(ctx.user, input)),
    export: publicProcedure
      .input(leadExportInputSchema)
      .query(({ ctx, input }) => exportLeads(ctx.user, input)),
  }),
});

export type AppRouter = typeof appRouter;
