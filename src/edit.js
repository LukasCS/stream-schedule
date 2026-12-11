import { __ } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import {
	useBlockProps,
	InspectorControls,
	BlockControls,
} from '@wordpress/block-editor';
import {
	PanelBody,
	TextControl,
	ToggleControl,
	ComboboxControl,
	SelectControl,
	Button,
	ToolbarGroup,
	ToolbarButton,
	Notice,
} from '@wordpress/components';
import ServerSideRender from '@wordpress/server-side-render';
import { parseTime } from './schedule-time.mjs';

const DAYS = [
	{ value: 1, label: __( 'Monday', 'stream-schedule' ) },
	{ value: 2, label: __( 'Tuesday', 'stream-schedule' ) },
	{ value: 3, label: __( 'Wednesday', 'stream-schedule' ) },
	{ value: 4, label: __( 'Thursday', 'stream-schedule' ) },
	{ value: 5, label: __( 'Friday', 'stream-schedule' ) },
	{ value: 6, label: __( 'Saturday', 'stream-schedule' ) },
	{ value: 7, label: __( 'Sunday', 'stream-schedule' ) },
];

const ZONES = (
	typeof Intl.supportedValuesOf === 'function'
		? Intl.supportedValuesOf( 'timeZone' )
		: []
).map( ( z ) => ( { value: z, label: z.replace( /_/g, ' ' ) } ) );

export default function Edit( { attributes, setAttributes } ) {
	const { channelName, channelUrl, timeZone, showViewerTime, slots } =
		attributes;
	const [ preview, setPreview ] = useState( false );
	const blockProps = useBlockProps();

	const update = ( index, changes ) =>
		setAttributes( {
			slots: slots.map( ( s, i ) =>
				i === index ? { ...s, ...changes } : s
			),
		} );
	const remove = ( index ) =>
		setAttributes( { slots: slots.filter( ( _, i ) => i !== index ) } );
	const add = () => {
		const last = slots[ slots.length - 1 ];
		setAttributes( {
			slots: [
				...slots,
				{
					day: last ? ( last.day % 7 ) + 1 : 1,
					start: last?.start || '20:00',
					end: last?.end || '22:00',
					title: '',
					category: '',
				},
			],
		} );
	};

	const badRows = slots.filter(
		( s ) => parseTime( s.start ) === null || parseTime( s.end ) === null
	).length;

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarButton
						isPressed={ ! preview }
						onClick={ () => setPreview( false ) }
					>
						{ __( 'Edit', 'stream-schedule' ) }
					</ToolbarButton>
					<ToolbarButton
						isPressed={ preview }
						onClick={ () => setPreview( true ) }
					>
						{ __( 'Preview', 'stream-schedule' ) }
					</ToolbarButton>
				</ToolbarGroup>
			</BlockControls>

			<InspectorControls>
				<PanelBody title={ __( 'Channel', 'stream-schedule' ) }>
					<TextControl
						__nextHasNoMarginBottom
						label={ __( 'Channel name', 'stream-schedule' ) }
						value={ channelName }
						onChange={ ( v ) =>
							setAttributes( { channelName: v } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						type="url"
						label={ __(
							'Channel link (Twitch, YouTube, Kick…)',
							'stream-schedule'
						) }
						value={ channelUrl }
						onChange={ ( v ) => setAttributes( { channelUrl: v } ) }
					/>
				</PanelBody>
				<PanelBody title={ __( 'Time zone', 'stream-schedule' ) }>
					<ComboboxControl
						__nextHasNoMarginBottom
						label={ __(
							"Streamer's time zone",
							'stream-schedule'
						) }
						help={ __(
							'Leave empty to use the site time zone.',
							'stream-schedule'
						) }
						value={ timeZone }
						options={ ZONES }
						onChange={ ( v ) =>
							setAttributes( { timeZone: v || '' } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							"Also show times in the viewer's time zone",
							'stream-schedule'
						) }
						checked={ showViewerTime }
						onChange={ ( v ) =>
							setAttributes( { showViewerTime: v } )
						}
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				{ preview ? (
					<ServerSideRender
						block="stream-schedule/schedule"
						attributes={ attributes }
					/>
				) : (
					<div className="ss-editor">
						<p className="ss-editor-title">
							{ channelName ||
								__( 'Stream schedule', 'stream-schedule' ) }
						</p>
						{ badRows > 0 && (
							<Notice status="warning" isDismissible={ false }>
								{ __(
									'Rows without a valid start and end time are not shown on the page.',
									'stream-schedule'
								) }
							</Notice>
						) }
						{ slots.map( ( slot, i ) => (
							<div className="ss-editor-row" key={ i }>
								<SelectControl
									__nextHasNoMarginBottom
									label={ __( 'Day', 'stream-schedule' ) }
									value={ slot.day }
									options={ DAYS }
									onChange={ ( v ) =>
										update( i, { day: Number( v ) } )
									}
								/>
								<TextControl
									__nextHasNoMarginBottom
									type="time"
									label={ __( 'Start', 'stream-schedule' ) }
									value={ slot.start }
									onChange={ ( v ) =>
										update( i, { start: v } )
									}
								/>
								<TextControl
									__nextHasNoMarginBottom
									type="time"
									label={ __( 'End', 'stream-schedule' ) }
									value={ slot.end }
									onChange={ ( v ) =>
										update( i, { end: v } )
									}
								/>
								<TextControl
									__nextHasNoMarginBottom
									label={ __( 'Title', 'stream-schedule' ) }
									value={ slot.title }
									onChange={ ( v ) =>
										update( i, { title: v } )
									}
								/>
								<TextControl
									__nextHasNoMarginBottom
									label={ __(
										'Game or category',
										'stream-schedule'
									) }
									value={ slot.category }
									onChange={ ( v ) =>
										update( i, { category: v } )
									}
								/>
								<Button
									isDestructive
									variant="tertiary"
									onClick={ () => remove( i ) }
								>
									{ __( 'Remove', 'stream-schedule' ) }
								</Button>
							</div>
						) ) }
						<Button
							variant="secondary"
							onClick={ add }
							disabled={ slots.length >= 50 }
						>
							{ __( 'Add stream', 'stream-schedule' ) }
						</Button>
					</div>
				) }
			</div>
		</>
	);
}
