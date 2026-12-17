import { Client } from '@opensearch-project/opensearch';
import { GraphQLResolveInfo } from 'graphql';
import getFields from 'graphql-fields';
import get from 'lodash/get';

/** Fields selected on the nodes of a `hits` field: hits { edges { node { ... } } } */
export const getSelectedNodeFields = (info: GraphQLResolveInfo): Record<string, unknown> =>
  getFields(info)?.edges?.node || {};

/**
 * Wraps the client so every search is sent with the given extra params. The resolvers of @ferlab/next build the search
 * request themselves and do not let the caller set params such as `_source_excludes` or `size`.
 */
export const withSearchParams = (esClient: Client, extraParams: Record<string, unknown>): Client =>
  ({
    search: (params: Record<string, unknown>) => esClient.search({ ...params, ...extraParams }),
  }) as unknown as Client;

/**
 * Heavy parts of a biospecimen document to leave out of the response when they are not selected. `files` is by far the
 * largest (some biospecimens have 100+ files), mostly because of `files.sequencing_experiment`.
 * Excluding the unselected parts, rather than including the selected ones, keeps resolvers reading other fields than the
 * one they are named after working (ex: `websites` reads `website`).
 */
export const getBiospecimenSourceExcludes = (nodeFields: Record<string, unknown>): string[] => {
  const excludes = ['participant', 'study'].filter((field) => !nodeFields[field]);
  if (!nodeFields.files) {
    excludes.push('files');
  } else if (!get(nodeFields, 'files.hits.edges.node.sequencing_experiment')) {
    excludes.push('files.sequencing_experiment');
  }
  return excludes;
};
