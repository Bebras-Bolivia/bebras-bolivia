import { z } from "zod";
import { isSafeHref } from "../lib/safe-url.js";

// ── Reusable sub-schemas ──────────────────────────────────

const SafeHrefSchema = z.string().refine(isSafeHref, "El enlace usa un protocolo no permitido");

const LinkSchema = z.object({
  label: z.string(),
  href: SafeHrefSchema,
});

const NavigationLinkSchema = LinkSchema.extend({
  active: z.boolean().default(true),
});

const BrandColorSchema = z.enum([
  "yellow",
  "red",
  "green",
  "blue",
  "gray",
  "blueDark",
  "rose",
  "amber",
  "emerald",
  "sky",
  "indigo",
  "violet",
]);
const BrandPaletteSchema = z.array(BrandColorSchema).optional();

const PageMetaSchema = z.object({
  pageTitle: z.string().optional(),
  pageDescription: z.string().optional(),
});

export const SharedPageComponentSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("organizerInstitution"),
    accent: BrandColorSchema.optional(),
    tag: z.string(),
    name: z.string(),
    acronym: z.string(),
    location: z.string(),
    role: z.string(),
    description: z.string(),
    image: z.string(),
    linkLabel: z.string(),
    linkHref: SafeHrefSchema,
  }),
  z.object({
    type: z.literal("sectionRichText"),
    accent: BrandColorSchema.optional(),
    tag: z.string().optional(),
    heading: z.string().optional(),
    paragraphs: z.array(z.string()).optional(),
    tip: z.string().optional(),
    linkLabel: z.string().optional(),
    linkHref: SafeHrefSchema.optional(),
  }),
  z.object({
    type: z.literal("itemsGrid"),
    accent: BrandColorSchema.optional(),
    cardPalette: BrandPaletteSchema.optional(),
    tag: z.string().optional(),
    heading: z.string().optional(),
    intro: z.string().optional(),
    columns: z.number().int().min(1).max(4).optional(),
    mediaType: z.enum(["icon", "image", "number", "none"]).optional(),
    items: z.array(
      z.object({
        title: z.string().optional(),
        description: z.string().optional(),
        icon: z.string().optional(),
        image: z.string().optional(),
        number: z.string().optional(),
        linkLabel: z.string().optional(),
        linkHref: SafeHrefSchema.optional(),
        socialLinks: z
          .array(
            z.object({
              label: z.string(),
              href: SafeHrefSchema,
            })
          )
          .optional(),
        color: BrandColorSchema.optional(),
      })
    ),
  }),
  z.object({
    type: z.literal("linksList"),
    accent: BrandColorSchema.optional(),
    cardPalette: BrandPaletteSchema.optional(),
    tag: z.string().optional(),
    heading: z.string().optional(),
    links: z.array(
      z.object({
        label: z.string(),
        href: SafeHrefSchema,
        description: z.string().optional(),
        color: BrandColorSchema.optional(),
      })
    ),
  }),
  z.object({
    type: z.enum(["faqAccordion", "faqQuestions"]),
    categories: z.array(
      z.object({
        title: z.string(),
        color: BrandColorSchema.optional(),
        items: z.array(
          z.object({
            question: z.string(),
            answer: z.string(),
          })
        ),
      })
    ),
  }),
  z.object({
    type: z.literal("tabsGuide"),
    accent: BrandColorSchema.optional(),
    cardPalette: BrandPaletteSchema.optional(),
    sectionTag: z.string(),
    heading: z.string(),
    subtitle: z.string(),
    tabs: z.array(
      z.object({
        id: z.string(),
        label: z.string(),
        heading: z.string(),
        color: BrandColorSchema.optional(),
        items: z.array(
          z.object({
            title: z.string(),
            desc: z.string(),
          })
        ),
      })
    ),
  }),
  z.object({
    type: z.literal("formContact"),
    accent: BrandColorSchema.optional(),
    tag: z.string(),
    heading: z.string(),
    fields: z.object({
      name: z.object({ label: z.string(), placeholder: z.string() }),
      email: z.object({ label: z.string(), placeholder: z.string() }),
      role: z.object({
        label: z.string(),
        placeholder: z.string(),
        options: z.array(z.string()),
      }),
      message: z.object({ label: z.string(), placeholder: z.string() }),
    }),
    submitLabel: z.string(),
    disclaimer: z.string(),
  }),
  z.object({
    type: z.literal("featureList"),
    accent: BrandColorSchema.optional(),
    cardPalette: BrandPaletteSchema.optional(),
    tag: z.string().optional(),
    heading: z.string().optional(),
    intro: z.string().optional(),
    columns: z.number().int().min(1).max(4).optional(),
    items: z.array(
      z.object({
        title: z.string(),
        desc: z.string(),
        color: BrandColorSchema.optional(),
      })
    ),
    outro: z.string().optional(),
  }),
  z.object({
    type: z.literal("statsGrid"),
    accent: BrandColorSchema.optional(),
    cardPalette: BrandPaletteSchema.optional(),
    tag: z.string().optional(),
    heading: z.string().optional(),
    columns: z.number().int().min(1).max(4).optional(),
    stats: z.array(
      z.object({
        value: z.string(),
        label: z.string(),
        color: BrandColorSchema.optional(),
      })
    ),
    paragraphs: z.array(z.string()).optional(),
  }),
  z.object({
    type: z.literal("studentsAgeCategories"),
    accent: BrandColorSchema.optional(),
    cardPalette: BrandPaletteSchema.optional(),
    sectionTag: z.string(),
    heading: z.string(),
    subtitle: z.string(),
    categories: z.array(
      z.object({
        name: z.string(),
        age: z.string(),
        emoji: z.string().optional(),
        imageUrl: z.string().optional(),
        color: BrandColorSchema,
        desc: z.string(),
      })
    ),
  }),
  z.object({
    type: z.literal("studentsScoringTable"),
    accent: BrandColorSchema.optional(),
    sectionTag: z.string(),
    heading: z.string(),
    subtitle: z.string(),
    tableHeaders: z.array(z.string()),
    rows: z.array(
      z.object({
        label: z.string(),
        values: z.array(z.string()),
        status: z.string(),
      })
    ),
  }),
  z.object({
    type: z.literal("blogIndex"),
    emptyState: z.object({
      tag: z.string(),
      text: z.string(),
    }),
    readMoreLabel: z.string(),
  }),
  z.object({
    type: z.literal("blogPostUi"),
    backLabel: z.string(),
  }).strict(),
  z.object({
    type: z.literal("contactClassic"),
    accent: BrandColorSchema.optional(),
    cardPalette: BrandPaletteSchema.optional(),
    info: z.object({
      tag: z.string(),
      heading: z.string(),
      cards: z.array(
        z.object({
          icon: z.string(),
          title: z.string(),
          description: z.string(),
          linkLabel: z.string().optional(),
          linkHref: SafeHrefSchema.optional(),
          socialLinks: z
            .array(
              z.object({
                label: z.string(),
                href: SafeHrefSchema,
              })
            )
            .optional(),
          color: BrandColorSchema.optional(),
        })
      ),
    }),
    international: z.object({
      tag: z.string(),
      links: z.array(
        z.object({
          label: z.string(),
          href: SafeHrefSchema,
          description: z.string(),
        })
      ),
      color: BrandColorSchema.optional(),
    }),
    form: z.object({
      tag: z.string(),
      heading: z.string(),
      fields: z.object({
        name: z.object({ label: z.string(), placeholder: z.string() }),
        email: z.object({ label: z.string(), placeholder: z.string() }),
        role: z.object({
          label: z.string(),
          placeholder: z.string(),
          options: z.array(z.string()),
        }),
        message: z.object({ label: z.string(), placeholder: z.string() }),
      }),
      submitLabel: z.string(),
      disclaimer: z.string(),
      color: BrandColorSchema.optional(),
    }),
  }),
  z.object({
    type: z.literal("cta"),
    accent: BrandColorSchema.optional(),
    tag: z.string().optional(),
    heading: z.string(),
    text: z.string(),
    buttonLabel: z.string(),
    buttonHref: SafeHrefSchema,
  }),
]);

const CustomPageComponentSchema = SharedPageComponentSchema.refine(
  (component) => !["blogIndex", "blogPostUi"].includes(component.type),
  "Este componente solo puede usarse en el blog",
);

export const customPagesSchema = z.object({
  pages: z.array(
    z.object({
      id: z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      title: z.string().trim().min(1).max(80),
      slug: z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      active: z.boolean().default(true),
      header: z.object({
        tag: z.string(),
        heading: z.string(),
        subtitle: z.string(),
      }),
      components: z.array(CustomPageComponentSchema),
    }),
  ),
}).superRefine(({ pages }, ctx) => {
  const ids = new Set<string>();
  const slugs = new Set<string>();

  pages.forEach((page, index) => {
    if (page.id !== page.slug) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["pages", index, "id"], message: "El ID debe coincidir con el slug" });
    }
    if (ids.has(page.id)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["pages", index, "id"], message: "El ID debe ser único" });
    }
    if (slugs.has(page.slug)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["pages", index, "slug"], message: "El slug debe ser único" });
    }
    ids.add(page.id);
    slugs.add(page.slug);
  });
});

// ── Home page ─────────────────────────────────────────────

const HomeEditorialSectionSchema = z.object({
  type: z.literal("introEditorial"),
  accent: BrandColorSchema.optional(),
  number: z.string(),
  kicker: z.string(),
  asideText: z.string(),
  heading: z.string(),
  paragraphs: z.array(z.string()),
});

const HomeAgeCategoriesSectionSchema = z.object({
  type: z.literal("homeAgeCategories"),
  accent: BrandColorSchema.optional(),
  number: z.string(),
  kicker: z.string(),
  asideText: z.string(),
  heading: z.string(),
  linkLabel: z.string(),
  linkHref: SafeHrefSchema,
  items: z
    .array(
      z.object({
        name: z.string(),
        range: z.string(),
        color: BrandColorSchema,
        imageKey: z.string(),
        // URL de imagen externa opcional. Si se define, tiene prioridad sobre
        // imageKey (que selecciona una de las fotos incluidas en el sitio).
        imageUrl: z.string().optional(),
        author: z.string(),
        authorUrl: SafeHrefSchema,
      })
    )
    .min(1, "Debe existir al menos una categoría de edad"),
});

const HomeDualCtaSectionSchema = z.object({
  type: z.literal("homeDualCta"),
  cards: z.array(
    z.object({
      audience: z.string(),
      style: z.enum(["primary", "secondary"]),
      icon: z.string(),
      headingPrefix: z.string(),
      headingEmphasis: z.string(),
      headingSuffix: z.string(),
      linkLabel: z.string(),
      href: SafeHrefSchema,
    })
  ),
});

const HomeAboutSectionSchema = z.object({
  type: z.literal("aboutBebrasEditorial"),
  accent: BrandColorSchema.optional(),
  number: z.string(),
  kicker: z.string(),
  asideText: z.string(),
  heading: z.string(),
  paragraphs: z.array(z.string()),
});

const HomeSectionSchema = z.discriminatedUnion("type", [
  HomeEditorialSectionSchema,
  HomeAgeCategoriesSectionSchema,
  HomeDualCtaSectionSchema,
  HomeAboutSectionSchema,
]);

export const homeSchema = z.object({
  hero: z.object({
    eyebrow: z.string(),
    title: z.string(),
    subtitlePrimary: z.string(),
    subtitleSecondary: z.string(),
    buttonLabel: z.string(),
    buttonHref: SafeHrefSchema,
  }),
  sections: z.array(HomeSectionSchema),
  components: z.array(SharedPageComponentSchema).optional(),
});

// ── 2. categories.json ───────────────────────────────────

const AgeCategoryItemSchema = z.object({
  name: z.string(),
  age: z.string(),
  emoji: z.string().optional(),
  imageUrl: z.string().optional(),
  color: BrandColorSchema,
  desc: z.string(),
});

export const categoriesSchema = z.object({
  accent: BrandColorSchema.optional(),
  sectionTag: z.string(),
  heading: z.string(),
  subtitle: z.string(),
  categories: z.array(AgeCategoryItemSchema),
});

// ── 3. scoring.json ──────────────────────────────────────

export const scoringSchema = z.object({
  accent: BrandColorSchema.optional(),
  sectionTag: z.string(),
  heading: z.string(),
  subtitle: z.string(),
  tableHeaders: z.array(z.string()),
  rows: z.array(
    z.object({
      label: z.string(),
      values: z.array(z.string()),
      status: z.string(),
    })
  ),
});

// ── 4. faq.json ──────────────────────────────────────────

export const faqSchema = z.object({
  header: PageMetaSchema.extend({
    tag: z.string(),
    heading: z.string(),
    subtitle: z.string(),
  }),
  components: z.array(SharedPageComponentSchema),
});

// ── 5. teacher-instructions.json ─────────────────────────

export const teacherInstructionsSchema = z.object({
  header: z.object({
    sectionTag: z.string(),
    heading: z.string(),
    subtitle: z.string(),
  }),
  components: z.array(SharedPageComponentSchema),
});

// ── 6. sponsors.json ────────────────────────────────────

export const sponsorsSchema = z.object({
  header: PageMetaSchema.extend({
    tag: z.string(),
    heading: z.string(),
    subtitle: z.string(),
  }),
  components: z.array(SharedPageComponentSchema),
});

// ── 7. contact.json ─────────────────────────────────────

export const contactSchema = z.object({
  header: PageMetaSchema.extend({
    tag: z.string(),
    heading: z.string(),
    subtitle: z.string(),
  }),
  components: z.array(SharedPageComponentSchema),
});

// ── 8. registro.json ────────────────────────────────────

export const registroSchema = PageMetaSchema.extend({
  tag: z.string(),
  registration: z
    .object({
      openHref: SafeHrefSchema,
      openButton: z.string(),
      openHeading: z.string(),
      openParagraph: z.string(),
    })
    .optional(),
  heading: z.string(),
  paragraph: z.string(),
  disabledButton: z.string(),
  backButton: LinkSchema,
  notification: z.object({
    tag: z.string(),
    text: z.string(),
    instruction: z.string(),
    email: z.string(),
    suffix: z.string(),
  }),
  components: z.array(SharedPageComponentSchema).optional(),
});

// ── 9. estudiantes.json ─────────────────────────────────

export const estudiantesSchema = PageMetaSchema.extend({
  header: z.object({
    tag: z.string(),
    heading: z.string(),
    subtitle: z.string(),
  }),
  components: z.array(SharedPageComponentSchema),
});

// ── 10. docentes.json ────────────────────────────────────

export const docentesSchema = PageMetaSchema.extend({
  header: z.object({
    tag: z.string(),
    heading: z.string(),
    subtitle: z.string(),
  }),
  components: z.array(SharedPageComponentSchema),
});

// ── 11. blog-ui.json ─────────────────────────────────────

export const blogUiSchema = z.object({
  header: PageMetaSchema.extend({
    tag: z.string(),
    heading: z.string(),
    subtitle: z.string(),
  }),
  components: z.array(SharedPageComponentSchema),
});

// ── 12. page-composition.json ─────────────────────────────

const ChildPlacementSchema = z.object({
  enabled: z.boolean(),
  afterSectionId: z.string(),
});

export const pageCompositionSchema = z.object({
  docentes: z.object({
    teacherInstructions: ChildPlacementSchema,
  }),
  estudiantes: z.object({
    scoring: ChildPlacementSchema,
  }),
});

// ── 13. navigation.json (pie de página + navegación) ─────

const SocialIconSchema = z.enum([
  "facebook",
  "instagram",
  "tiktok",
  "youtube",
  "twitter",
  "x",
  "email",
]);

export const navigationSchema = z.object({
  links: z.array(NavigationLinkSchema),
  cta: LinkSchema.optional(),
  socialLinks: z.array(
    z.object({
      label: z.string(),
      href: SafeHrefSchema,
      icon: SocialIconSchema,
    })
  ),
  footer: z
    .object({
      copyrightText: z.string(),
      trademarkNote: z.string(),
      trademarkUrl: SafeHrefSchema,
    })
    .optional(),
});

// ── certificate.json ────────────────────────────────────

const CertificateLogoSrcSchema = z
  .string()
  .trim()
  .min(1)
  .refine((value) => /^\/(?!\/)[^\s]*$/.test(value) || /^https:\/\/[^\s]+$/.test(value), "Imagen no válida");

const CertificateLogoSchema = z.object({
  id: z.string().min(1).max(40),
  src: CertificateLogoSrcSchema,
  alt: z.string().max(120),
  height: z.number().min(2).max(12),
});

const CertificateSignatureSchema = z.object({
  id: z.string().min(1).max(40),
  src: CertificateLogoSrcSchema,
  name: z.string().trim().min(1).max(80),
  role: z.string().trim().max(80),
});

export const certificateSchema = z.object({
  logos: z.array(CertificateLogoSchema).max(8),
  signatures: z.array(CertificateSignatureSchema).max(2).default([]),
});

// ── Schema registry (filename → schema) ──────────────────

export const contentSchemas: Record<string, z.ZodType> = {
  "home.json": homeSchema,
  "categories.json": categoriesSchema,
  "scoring.json": scoringSchema,
  "faq.json": faqSchema,
  "teacher-instructions.json": teacherInstructionsSchema,
  "sponsors.json": sponsorsSchema,
  "contact.json": contactSchema,
  "registro.json": registroSchema,
  "estudiantes.json": estudiantesSchema,
  "docentes.json": docentesSchema,
  "blog-ui.json": blogUiSchema,
  "page-composition.json": pageCompositionSchema,
  "navigation.json": navigationSchema,
  "custom-pages.json": customPagesSchema,
  "certificate.json": certificateSchema,
};

/** All valid content file names */
export const CONTENT_FILES = Object.keys(contentSchemas);
