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

/** A heavy part of a document: its path in the ES document and the GraphQL selection that needs it. */
export type HeavyField = { source: string; selection: string };

/**
 * Paths of the heavy fields to leave out of the ES response because the query does not select them. Excluding the
 * unselected parts, rather than including the selected ones, keeps resolvers reading other fields than the one they are
 * named after working.
 * Parents must come before their children: a child is not listed when its parent is already excluded.
 */
export const getSourceExcludes = (nodeFields: Record<string, unknown>, heavyFields: HeavyField[]): string[] =>
  heavyFields.reduce<string[]>((excludes, { source, selection }) => {
    const parentExcluded = excludes.some((exclude) => source.startsWith(`${exclude}.`));
    return parentExcluded || get(nodeFields, selection) ? excludes : [...excludes, source];
  }, []);

/** Client for a `hits` resolver that leaves the unselected heavy fields out of the ES response. */
export const withSourceExcludes = (esClient: Client, info: GraphQLResolveInfo, heavyFields: HeavyField[]): Client =>
  withSearchParams(esClient, { _source_excludes: getSourceExcludes(getSelectedNodeFields(info), heavyFields) });

/** Client for an `aggregations` resolver: size 0, otherwise ES also returns 10 full documents that are never used. */
export const withoutHits = (esClient: Client): Client => withSearchParams(esClient, { size: 0 });

const FILES_NODE = 'files.hits.edges.node';
const FILES_HEAVY_FIELDS: HeavyField[] = [
  { source: 'files', selection: 'files' },
  { source: 'files.biospecimens', selection: `${FILES_NODE}.biospecimens` },
  { source: 'files.sequencing_experiment', selection: `${FILES_NODE}.sequencing_experiment` },
  {
    source: 'files.sequencing_experiment.analysis_files',
    selection: `${FILES_NODE}.sequencing_experiment.analysis_files`,
  },
];

export const BIOSPECIMEN_HEAVY_FIELDS: HeavyField[] = [
  { source: 'participant', selection: 'participant' },
  { source: 'study', selection: 'study' },
  ...FILES_HEAVY_FIELDS,
];

export const PARTICIPANT_HEAVY_FIELDS: HeavyField[] = FILES_HEAVY_FIELDS;
