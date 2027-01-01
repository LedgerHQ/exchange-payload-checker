import type { SwapPayloadIssue } from "@ledgerhq/hw-app-exchange";
import {
  Table,
  TableBody,
  TableCol,
  TableColGroup,
  TableHeader,
  TableHeaderCell,
  TableHeaderRow,
  TableRoot,
  TableRow,
  Tag,
} from "@ledgerhq/lumen-ui-react";

// Plain <td> instead of Lumen's TableCell, which always truncates: long values must wrap.
const CELL = "px-12 py-8 align-top body-3 text-base whitespace-normal";
export const BREAK_ANYWHERE = `${CELL} font-mono break-all`;
const BREAK_WORDS = `${CELL} break-words`;
export const ROW = "border-b border-muted-subtle last:border-b-0";

export const IssuesTable = ({ issues }: { issues: SwapPayloadIssue[] }) => (
  <TableRoot>
    <Table>
      <TableColGroup>
        <TableCol className="w-112" />
        <TableCol className="w-224" />
        <TableCol className="w-176" />
        <TableCol />
      </TableColGroup>
      <TableHeader>
        <TableHeaderRow>
          <TableHeaderCell>Severity</TableHeaderCell>
          <TableHeaderCell>Code</TableHeaderCell>
          <TableHeaderCell>Field</TableHeaderCell>
          <TableHeaderCell>Message</TableHeaderCell>
        </TableHeaderRow>
      </TableHeader>
      <TableBody>
        {issues.map((issue, index) => (
          <TableRow key={`${issue.code}-${issue.field ?? ""}-${index}`} className={ROW}>
            <td className={CELL}>
              <Tag
                size="sm"
                appearance={issue.severity === "error" ? "error" : "warning"}
                label={issue.severity}
              />
            </td>
            <td className={BREAK_ANYWHERE}>{issue.code}</td>
            <td className={BREAK_ANYWHERE}>{issue.field ?? "-"}</td>
            <td className={BREAK_WORDS}>{issue.message}</td>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </TableRoot>
);
