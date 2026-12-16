import { RBAC } from '@/access/RBAC';
import { startedModelFilter } from '@/access/filters/startedModelFilter';
import { allowAll } from '@/access/methods/allowAll';
import { allowedRoles } from '@/access/methods/allowedRoles';
import { Groups } from '@/collections/shared/groups';
import { slugField } from '@/fields/slug';
import { announceFields } from '@/fields/announce';
import {
  MetaDescriptionField,
  MetaImageField,
  MetaTitleField,
  OverviewField,
  PreviewField,
} from '@payloadcms/plugin-seo/fields';
import { lexicalEditor } from '@payloadcms/richtext-lexical';
import { CollectionConfig } from 'payload';
import {
  removeModelFromRelatedPostsOnDelete,
  syncRelatedPostsOnModelChange,
} from './hooks/syncRelatedPosts';
import { stopTimerOnComplete } from './hooks/stopTimerOnComplete';

export const Models: CollectionConfig<'models'> = {
  slug: 'models',
  access: {
    read: RBAC(allowAll(), [startedModelFilter], 'models', 'read'),
    create: RBAC(allowedRoles(['admin']), [], 'models', 'create'),
    update: RBAC(allowedRoles(['admin']), [], 'models', 'update'),
    delete: RBAC(allowedRoles(['admin']), [], 'models', 'delete'),
    readVersions: RBAC(allowedRoles(['admin']), [], 'models', 'readVersions'),
    unlock: RBAC(allowedRoles(['admin']), [], 'models', 'unlock'),
    admin: RBAC(allowedRoles(['admin']), [], 'models', 'admin'),
  },
  enableQueryPresets: true,
  labels: {
    singular: 'Model',
    plural: 'Models',
  },
  trash: true,
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'totalTime', 'model_meta.status'],
    group: Groups.models,
    description: 'A built model, not to be confused with a kit',
    components: {
      edit: {
        beforeDocumentControls: [
          {
            path: '@/components/PreviewButton#PreviewButton',
          },
          {
            path: '@/components/AnnounceButton#AnnounceButton',
          },
        ],
      },
    },
  },
  hooks: {
    beforeOperation: [
      ({ args, operation }) => {
        if (operation == 'read') {
          const readArgs = args as any;
          if (!readArgs.where) {
            readArgs.where = {};
          }

          if (!readArgs.where['model_meta.status']) {
            readArgs.where['model_meta.status'] = {
              not_equals: 'NOT_STARTED',
            };
          }
        }
      },
    ],
    afterChange: [syncRelatedPostsOnModelChange, stopTimerOnComplete],
    afterDelete: [removeModelFromRelatedPostsOnDelete],
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      label: 'Model name',
      admin: {
        components: {
          // List view: featured image thumbnail + name in one column.
          Cell: '@/components/ModelListCells/ModelTitleCell#ModelTitleCell',
        },
      },
      hooks: {
        beforeChange: [
          async ({ data, req, value }) => {
            if (data?.title === undefined || data?.title === '') {
              const kit = await req.payload.findByID({
                collection: 'kits',
                id: data?.model_meta?.kit,
              });

              if (kit?.title) {
                return kit.full_title;
              }
            } else {
              return value;
            }
          },
        ],
      },
    },
    ...slugField('title'),
    announceFields,
    {
      name: 'timeTracker',
      type: 'ui',
      admin: {
        position: 'sidebar',
        disableListColumn: true,
        components: {
          Field: '@/components/ModelTimeTracker#ModelTimeTracker',
        },
      },
    },
    {
      // List-view column only: renders nothing on the edit page.
      name: 'totalTime',
      type: 'ui',
      label: 'Time Tracked',
      admin: {
        components: {
          Cell: '@/components/ModelListCells/TotalTimeCell#TotalTimeCell',
        },
      },
    },
    {
      type: 'group',
      name: 'timeTracking',
      label: 'Time Tracking',
      admin: {
        position: 'sidebar',
        hidden: true,
      },
      fields: [
        {
          name: 'totalSeconds',
          type: 'number',
          defaultValue: 0,
          admin: {
            readOnly: true,
            description: 'Sum of all finished time entries. Maintained automatically.',
          },
          // Only the time-entry hooks write this (via payload.db, bypassing
          // access). Blocking writes here stops a stale admin form from
          // overwriting the total when the model is saved.
          access: {
            create: () => false,
            update: () => false,
          },
        },
      ],
    },
    {
      type: 'group',
      name: 'model_meta',
      label: 'Model Meta',
      admin: {
        position: 'sidebar',
      },
      fields: [
        {
          name: 'featuredImage',
          type: 'upload',
          relationTo: 'media',
          required: true,
        },
        {
          name: 'status',
          type: 'select',
          options: [
            {
              label: 'Not Started',
              value: 'NOT_STARTED',
            },
            {
              label: 'In Progress',
              value: 'IN_PROGRESS',
            },
            {
              label: 'Completed',
              value: 'COMPLETED',
            },
          ],
          required: true,
        },
        {
          name: 'completionDate',
          type: 'date',
          admin: {
            date: {
              pickerAppearance: 'dayOnly',
            },
            condition: (siblingData) => {
              return siblingData?.model_meta.status === 'COMPLETED';
            },
          },
        },
        {
          name: 'kit',
          type: 'relationship',
          relationTo: 'kits',
          required: true,
        },
        {
          name: 'tags',
          type: 'relationship',
          relationTo: 'models-tags',
          hasMany: true,
          admin: {
            appearance: 'drawer',
          },
        },

        {
          name: 'videos',
          type: 'array',
          admin: {
            initCollapsed: true,
            components: {
              RowLabel: {
                path: '@/components/RowLabel#RowLabel',
              },
            },
          },
          fields: [
            {
              name: 'title',
              type: 'text',
              required: true,
            },
            {
              name: 'url',
              type: 'text',
              label: 'Video URL',
            },
          ],
        },
      ],
    },
    {
      // Display-only wrapper: both fields keep their data paths
      // (`relatedPosts`, `relatedResources.relatedModels`).
      type: 'group',
      label: 'Related Resources',
      admin: {
        position: 'sidebar',
      },
      fields: [
        {
          name: 'relatedPosts',
          type: 'relationship',
          hasMany: true,
          relationTo: 'posts',
          label: 'Related Articles',
          admin: {
            description: 'Link articles from this model. Also editable from the article.',
          },
        },
        {
          type: 'group',
          name: 'relatedResources',
          label: false,
          admin: {
            hideGutter: true,
          },
          fields: [
            {
              name: 'relatedModels',
              type: 'relationship',
              hasMany: true,
              relationTo: 'models',
              label: 'Related Models',
              filterOptions: ({ id }) => {
                return {
                  id: {
                    not_in: [id],
                  },
                };
              },
            },
          ],
        },
      ],
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Content',
          fields: [
            {
              type: 'array',
              name: 'buildLog',
              label: 'Build Log',
              fields: [
                {
                  name: 'title',
                  type: 'text',
                  required: true,
                },
                {
                  name: 'content',
                  type: 'richText',
                  editor: lexicalEditor({
                    features: ({ rootFeatures }) => {
                      return [...rootFeatures];
                    },
                  }),
                },
              ],
              admin: {
                initCollapsed: true,
                components: {
                  RowLabel: {
                    path: '@/components/RowLabel#RowLabel',
                  },
                },
              },
            },
          ],
        },
        {
          label: 'Images',
          fields: [
            {
              type: 'upload',
              relationTo: 'media',
              name: 'image',

              hasMany: true,
            },
          ],
        },
        {
          name: 'meta',
          label: 'SEO',
          fields: [
            OverviewField({
              titlePath: 'meta.title',
              descriptionPath: 'meta.description',
              imagePath: 'meta.image',
            }),
            MetaTitleField({
              hasGenerateFn: true,
            }),
            MetaDescriptionField({
              hasGenerateFn: true,
            }),
            MetaImageField({
              hasGenerateFn: true,
              relationTo: 'media',
              overrides: {
                admin: {
                  allowCreate: true,
                },
              },
            }),
            PreviewField({
              hasGenerateFn: true,
              titlePath: 'meta.title',
              descriptionPath: 'meta.description',
            }),
          ],
        },
      ],
    },
  ],
};
