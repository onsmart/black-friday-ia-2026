import { publicProcedure, router } from "./trpc.js";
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
} from "./leads.js";

export const appRouter = router({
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
