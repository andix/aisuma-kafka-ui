import PageLoader from 'components/common/PageLoader/PageLoader';
import { Table } from 'components/common/table/Table/Table.styled';
import TableHeaderCell from 'components/common/table/TableHeaderCell/TableHeaderCell';
import { TopicMessage } from 'generated-sources';
import React, { useContext, useState, useCallback } from 'react';
import {
  getTopicMessges,
  getIsTopicMessagesFetching,
} from 'redux/reducers/topicMessages/selectors';
import TopicMessagesContext from 'components/contexts/TopicMessagesContext';
import { useAppSelector } from 'lib/hooks/redux';
import { Button } from 'components/common/Button/Button';
import { useSearchParams } from 'react-router-dom';
import { MESSAGES_PER_PAGE } from 'lib/constants';
import * as S from 'components/common/NewTable/Table.styled';
import { useSendMessage } from 'lib/hooks/api/topics';
import useAppParams from 'lib/hooks/useAppParams';
import { RouteParamsClusterTopic } from 'lib/paths';

import PreviewModal from './PreviewModal';
import Message, { PreviewFilter } from './Message';

const getMessageKey = (message: TopicMessage): string =>
  [message.offset, message.timestamp, message.key, message.partition].join('-');

const MessagesTable: React.FC = () => {
  const [previewFor, setPreviewFor] = useState<string | null>(null);

  const [keyFilters, setKeyFilters] = useState<PreviewFilter[]>([]);
  const [contentFilters, setContentFilters] = useState<PreviewFilter[]>([]);
  const [selectedMessages, setSelectedMessages] = useState<Set<string>>(
    new Set()
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const page = searchParams.get('page');
  const { isLive } = useContext(TopicMessagesContext);

  const { clusterName, topicName } = useAppParams<RouteParamsClusterTopic>();
  const sendMessage = useSendMessage({ clusterName, topicName });

  const messages = useAppSelector(getTopicMessges);
  const isFetching = useAppSelector(getIsTopicMessagesFetching);

  const isTailing = isLive && isFetching;

  // Pagination is disabled in live mode, also we don't want to show the button
  // if we are fetching the messages or if we are at the end of the topic
  const isPaginationDisabled = isTailing || isFetching;

  const isNextPageButtonDisabled =
    isPaginationDisabled || messages.length < Number(MESSAGES_PER_PAGE);
  const isPrevPageButtonDisabled =
    isPaginationDisabled || !Number(searchParams.get('page'));

  const handleToggleSelect = useCallback((messageKey: string) => {
    setSelectedMessages((prev) => {
      const next = new Set(prev);
      if (next.has(messageKey)) {
        next.delete(messageKey);
      } else {
        next.add(messageKey);
      }
      return next;
    });
  }, []);

  const handleSelectAll = useCallback(() => {
    if (selectedMessages.size === messages.length) {
      setSelectedMessages(new Set());
    } else {
      setSelectedMessages(new Set(messages.map(getMessageKey)));
    }
  }, [selectedMessages.size, messages]);

  const handleReproduceChecked = useCallback(async () => {
    const checkedMessages = messages.filter((msg) =>
      selectedMessages.has(getMessageKey(msg))
    );
    for (const msg of checkedMessages) {
      // eslint-disable-next-line no-await-in-loop
      await sendMessage.mutateAsync({
        partition: msg.partition,
        key: msg.key ?? undefined,
        content: msg.content ?? undefined,
        headers: msg.headers ?? undefined,
        keySerde: msg.keySerde ?? undefined,
        valueSerde: msg.valueSerde ?? undefined,
      });
    }
    setSelectedMessages(new Set());
  }, [messages, selectedMessages, sendMessage]);

  const handleNextPage = () => {
    searchParams.set('page', String(Number(page || 0) + 1));
    setSearchParams(searchParams);
  };

  const handlePrevPage = () => {
    searchParams.set('page', String(Number(page || 0) - 1));
    setSearchParams(searchParams);
  };

  return (
    <div style={{ position: 'relative' }}>
      {previewFor !== null && (
        <PreviewModal
          values={previewFor === 'key' ? keyFilters : contentFilters}
          toggleIsOpen={() => setPreviewFor(null)}
          setFilters={(payload: PreviewFilter[]) =>
            previewFor === 'key'
              ? setKeyFilters(payload)
              : setContentFilters(payload)
          }
        />
      )}
      {selectedMessages.size > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 0',
          }}
        >
          <Button
            buttonType="secondary"
            buttonSize="M"
            inProgress={sendMessage.isLoading}
            onClick={handleReproduceChecked}
          >
            Reproduce Checked ({selectedMessages.size})
          </Button>
          <Button
            buttonType="secondary"
            buttonSize="M"
            onClick={() => setSelectedMessages(new Set())}
          >
            Clear selection
          </Button>
        </div>
      )}
      <Table isFullwidth>
        <thead>
          <tr>
            <TableHeaderCell>
              <input
                type="checkbox"
                checked={
                  messages.length > 0 &&
                  selectedMessages.size === messages.length
                }
                onChange={handleSelectAll}
                aria-label="Select all messages"
                title="Select all"
              />
            </TableHeaderCell>
            <TableHeaderCell> </TableHeaderCell>
            <TableHeaderCell title="Offset" />
            <TableHeaderCell title="Partition" />
            <TableHeaderCell title="Timestamp" />
            <TableHeaderCell
              title="Key"
              previewText={`Preview ${
                keyFilters.length ? `(${keyFilters.length} selected)` : ''
              }`}
              onPreview={() => setPreviewFor('key')}
            />
            <TableHeaderCell
              title="Value"
              previewText={`Preview ${
                contentFilters.length
                  ? `(${contentFilters.length} selected)`
                  : ''
              }`}
              onPreview={() => setPreviewFor('content')}
            />
            <TableHeaderCell> </TableHeaderCell>
          </tr>
        </thead>
        <tbody>
          {messages.map((message: TopicMessage) => {
            const msgKey = getMessageKey(message);
            return (
              <Message
                key={msgKey}
                message={message}
                keyFilters={keyFilters}
                contentFilters={contentFilters}
                isSelected={selectedMessages.has(msgKey)}
                onToggleSelect={handleToggleSelect}
                messageKey={msgKey}
              />
            );
          })}
          {isFetching && isLive && !messages.length && (
            <tr>
              <td colSpan={10}>
                <PageLoader />
              </td>
            </tr>
          )}
          {messages.length === 0 && !isFetching && (
            <tr>
              <td colSpan={10}>No messages found</td>
            </tr>
          )}
        </tbody>
      </Table>
      <S.Pagination>
        <S.Pages>
          <Button
            buttonType="secondary"
            buttonSize="L"
            disabled={isPrevPageButtonDisabled}
            onClick={handlePrevPage}
          >
            ← Back
          </Button>
          <Button
            buttonType="secondary"
            buttonSize="L"
            disabled={isNextPageButtonDisabled}
            onClick={handleNextPage}
          >
            Next →
          </Button>
        </S.Pages>
      </S.Pagination>
    </div>
  );
};

export default MessagesTable;
