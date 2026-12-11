<?php
/**
 * Front-end markup for the Stream Schedule block.
 *
 * The page shows the schedule in the streamer's time zone and the status as
 * of when the page was made. view.js then keeps the status current and adds
 * each time in the viewer's own zone.
 *
 * @package Stream_Schedule
 *
 * @var array $attributes Block attributes.
 */

use Stream_Schedule\Schedule;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$stream_schedule_tz    = Schedule::zone( $attributes['timeZone'] ?? '' ) ?? wp_timezone();
$stream_schedule_slots = Schedule::clean_slots( $attributes['slots'] ?? array() );
$stream_schedule_now   = time();
$stream_schedule_state = Schedule::status( $stream_schedule_slots, $stream_schedule_now, $stream_schedule_tz );
$stream_schedule_zone  = $stream_schedule_tz->getName();
$stream_schedule_utc   = ( new DateTimeImmutable( 'now', $stream_schedule_tz ) )->format( 'P' );

$stream_schedule_by_day = array();
foreach ( $stream_schedule_slots as $stream_schedule_slot ) {
	$stream_schedule_by_day[ $stream_schedule_slot['day'] ][] = $stream_schedule_slot;
}

$stream_schedule_live = $stream_schedule_state['live'];
$stream_schedule_next = $stream_schedule_state['next'];
?>
<div
	<?php
	echo get_block_wrapper_attributes( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		array(
			'data-time-zone'        => $stream_schedule_zone,
			'data-slots'            => wp_json_encode( $stream_schedule_slots ),
			'data-show-viewer-time' => empty( $attributes['showViewerTime'] ) ? '0' : '1',
		)
	);
	?>
>
	<?php if ( ! empty( $attributes['channelName'] ) ) : ?>
		<p class="ss-channel">
			<?php if ( ! empty( $attributes['channelUrl'] ) ) : ?>
				<a href="<?php echo esc_url( $attributes['channelUrl'] ); ?>" rel="noopener"><?php echo esc_html( $attributes['channelName'] ); ?></a>
			<?php else : ?>
				<?php echo esc_html( $attributes['channelName'] ); ?>
			<?php endif; ?>
		</p>
	<?php endif; ?>

	<p class="ss-status <?php echo $stream_schedule_live ? 'is-live' : ''; ?>" aria-live="polite">
		<?php
		if ( $stream_schedule_live ) {
			printf(
				/* translators: 1: stream title, 2: end time */
				esc_html__( 'Live now: %1$s (until %2$s)', 'stream-schedule' ),
				esc_html( $stream_schedule_live['title'] ? $stream_schedule_live['title'] : __( 'stream', 'stream-schedule' ) ),
				esc_html( $stream_schedule_live['end'] )
			);
		} elseif ( $stream_schedule_next ) {
			printf(
				/* translators: 1: day, 2: start time, 3: stream title, 4: time left */
				esc_html__( 'Next: %1$s %2$s, %3$s, in %4$s', 'stream-schedule' ),
				esc_html( Schedule::DAYS[ $stream_schedule_next['day'] ] ),
				esc_html( $stream_schedule_next['start'] ),
				esc_html( $stream_schedule_next['title'] ? $stream_schedule_next['title'] : __( 'stream', 'stream-schedule' ) ),
				esc_html( Schedule::countdown( $stream_schedule_state['next_starts'] - $stream_schedule_now ) )
			);
		} else {
			esc_html_e( 'No streams scheduled.', 'stream-schedule' );
		}
		?>
	</p>

	<?php if ( $stream_schedule_by_day ) : ?>
		<ul class="ss-week">
			<?php foreach ( $stream_schedule_by_day as $stream_schedule_day => $stream_schedule_day_slots ) : ?>
				<li class="ss-day">
					<span class="ss-day-name"><?php echo esc_html( Schedule::DAYS[ $stream_schedule_day ] ); ?></span>
					<ul class="ss-slots">
						<?php foreach ( $stream_schedule_day_slots as $stream_schedule_slot ) : ?>
							<li class="ss-slot" data-day="<?php echo esc_attr( $stream_schedule_slot['day'] ); ?>" data-start="<?php echo esc_attr( $stream_schedule_slot['start'] ); ?>" data-end="<?php echo esc_attr( $stream_schedule_slot['end'] ); ?>">
								<span class="ss-time"><?php echo esc_html( $stream_schedule_slot['start'] . ' to ' . $stream_schedule_slot['end'] ); ?></span>
								<?php if ( $stream_schedule_slot['title'] ) : ?>
									<span class="ss-title"><?php echo esc_html( $stream_schedule_slot['title'] ); ?></span>
								<?php endif; ?>
								<?php if ( $stream_schedule_slot['category'] ) : ?>
									<span class="ss-category"><?php echo esc_html( $stream_schedule_slot['category'] ); ?></span>
								<?php endif; ?>
								<span class="ss-viewer-time" hidden></span>
							</li>
						<?php endforeach; ?>
					</ul>
				</li>
			<?php endforeach; ?>
		</ul>
	<?php endif; ?>

	<p class="ss-zone">
		<?php
		printf(
			/* translators: 1: time zone name, 2: UTC offset */
			esc_html__( 'Times are in %1$s (UTC%2$s).', 'stream-schedule' ),
			esc_html( str_replace( '_', ' ', $stream_schedule_zone ) ),
			esc_html( $stream_schedule_utc )
		);
		?>
	</p>
</div>
